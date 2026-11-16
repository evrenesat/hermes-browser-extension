"""Behavioral coverage for the capture upload route (bounded body, session
header, JSON shape, disabled store, happy path with plugin-issued id)."""

import asyncio
import importlib.util
import json
import pathlib
import sys
import unittest

root = pathlib.Path(__file__).resolve().parents[1] / 'companion-plugin'
spec = importlib.util.spec_from_file_location('capture_route_plugin', root / '__init__.py', submodule_search_locations=[str(root)])
plugin = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = plugin
spec.loader.exec_module(plugin)
storemod = sys.modules['capture_route_plugin.context_store']

try:
    from aiohttp.test_utils import TestClient, TestServer
    from aiohttp import web
    HAVE_AIOHTTP = True
except ImportError:
    HAVE_AIOHTTP = False

CAPTURE_PATH = '/api/plugins/hermes-browser-extension/capture'


def owner(session='sess-A'):
    return storemod.ContextOwner(f'session:{session}', session, 'turn-1', 'task-1')


class RecordingCtx:
    def __init__(self):
        self.tools = []
        self.hooks = []
        self.skills = []
        self.factories = []

    def get_config(self, key, default=None):
        return default

    def register_tool(self, **kwargs):
        self.tools.append(kwargs['name'])

    def register_hook(self, name, callback):
        self.hooks.append(name)

    def register_skill(self, name, path):
        pass

    def register_platform_handler(self, platform, factory):
        self.factories.append(factory)


class Adapter:
    def _check_auth(self, request):
        if request.headers.get('Authorization') == 'Bearer fixture-token':
            return None
        return web.json_response({'error': {'code': 'gateway_auth_failed'}}, status=401)


@unittest.skipUnless(HAVE_AIOHTTP, 'aiohttp is unavailable')
class CaptureRouteTests(unittest.TestCase):
    def setUp(self):
        plugin.STORE = storemod.BrowserContextStore()
        hooks = sys.modules['capture_route_plugin.hooks']
        hooks.set_store(plugin.STORE)
        self.ctx = RecordingCtx()
        plugin.register(self.ctx)
        self.loop = asyncio.new_event_loop()
        self.client = None

        async def build():
            app = web.Application()
            self.ctx.factories[0](app, Adapter())
            server = TestServer(app)
            client = TestClient(server)
            await client.start_server()
            return client

        self.client = self.loop.run_until_complete(build())

    def tearDown(self):
        async def close():
            await self.client.close()
        self.loop.run_until_complete(close())
        self.loop.close()

    def post(self, body=None, *, raw=None, session='sess-A', auth='Bearer fixture-token', headers=None):
        async def run():
            send_headers = {'Authorization': auth}
            if session:
                send_headers['X-Hermes-Session-Id'] = session
            if headers:
                send_headers.update(headers)
            data = raw if raw is not None else json.dumps(body or {}).encode()
            return await self.client.post(CAPTURE_PATH, data=data, headers=send_headers)
        return self.loop.run_until_complete(run())

    def test_happy_path_returns_plugin_issued_id(self):
        response = self.post({'text': 'full page text', 'clipped': True})
        self.assertEqual(response.status, 200)
        payload = response.response  # not used; body read below
        body = self.loop.run_until_complete(response.json()) if False else json.loads(self.loop.run_until_complete(response.text()))
        self.assertEqual(body['object'], 'hermes.browser_companion.capture_upload')
        self.assertRegex(body['capture_id'], r'^[a-f0-9]{32}$')
        self.assertEqual(body['chunk_chars'], 24000)
        self.assertEqual(body['adopts'], 'named-turn')
        # The id is immediately adoptable by the session's next naming turn.
        store = plugin.STORE
        self.assertTrue(store.captures.upload('sess-A', 'second upload')['available'])

    def test_missing_session_is_refused(self):
        response = self.post({'text': 'x'}, session='')
        self.assertEqual(response.status, 400)

    def test_invalid_json_is_refused(self):
        response = self.post(raw=b'not json')
        self.assertEqual(response.status, 400)

    def test_missing_text_field_is_refused(self):
        response = self.post({'nope': 1})
        self.assertEqual(response.status, 400)

    def test_oversized_body_is_refused(self):
        response = self.post(raw=b'{"text":"' + b'x' * (3_300_000) + b'"}')
        self.assertEqual(response.status, 413)

    def test_unauthenticated_is_refused(self):
        response = self.post({'text': 'x'}, auth='Bearer wrong')
        self.assertEqual(response.status, 401)

    def test_disabled_store_refuses_with_422(self):
        plugin.STORE.captures.configure(enabled=False)
        response = self.post({'text': 'x'})
        self.assertEqual(response.status, 422)


if __name__ == '__main__':
    unittest.main()