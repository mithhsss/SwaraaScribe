import os
import unittest
from unittest.mock import AsyncMock, patch

import httpx
from fastapi import HTTPException
from fastapi.testclient import TestClient

from server.app import app


class BrainTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.intent = {"transcript": "I'd like the second one", "candidates": ["Select A", "Select B"]}

    @patch.dict(os.environ, {"GROQ_API_KEY": ""})
    def test_no_key(self):
        self.assertEqual(self.client.get("/api/brain/status").json(), {"configured": False})
        self.assertEqual(self.client.post("/api/brain/intent", json=self.intent).json(), {"choice": 0})
        response = self.client.post("/api/brain/lesson", json={"message": "Teach me fractions", "history": []})
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {"detail": "key_missing"})

    @patch.dict(os.environ, {"GROQ_API_KEY": "test-only"})
    @patch("server.app.groq", new_callable=AsyncMock)
    def test_intent_validates_before_returning(self, groq):
        for output, choice in [('{"choice":2}', 2), ('{"choice":3}', 0), ('{"choice":"2"}', 0),
                               ('{"choice":2,"action":"submit"}', 0), ('invalid', 0)]:
            with self.subTest(output=output):
                groq.return_value = output
                self.assertEqual(self.client.post("/api/brain/intent", json=self.intent).json(), {"choice": choice})
        groq.side_effect = HTTPException(503, "quota_unavailable")
        self.assertEqual(self.client.post("/api/brain/intent", json=self.intent).json(), {"choice": 0})

    @patch.dict(os.environ, {"GROQ_API_KEY": "test-only"})
    @patch("server.app.groq", new_callable=AsyncMock)
    def test_lesson_validates_plain_reply(self, groq):
        request = {"message": "Teach me fractions", "history": []}
        groq.return_value = '{"reply":"What does one half mean to you?"}'
        response = self.client.post("/api/brain/lesson", json=request)
        self.assertEqual(response.json(), {"reply": "What does one half mean to you?"})
        groq.return_value = '{"reply":"","choice":1}'
        self.assertEqual(self.client.post("/api/brain/lesson", json=request).status_code, 503)

    @patch.dict(os.environ, {"GROQ_API_KEY": "test-only", "GROQ_MODEL": "openai/gpt-oss-20b"})
    @patch("server.app.httpx.AsyncClient")
    def test_groq_chat_completion_contract(self, client_factory):
        client = client_factory.return_value.__aenter__.return_value
        client.post.return_value = httpx.Response(
            200,
            request=httpx.Request("POST", "https://api.groq.com/openai/v1/chat/completions"),
            json={"choices": [{"finish_reason": "stop", "message": {"content": '{"choice":2}'}}]},
        )
        self.assertEqual(self.client.post("/api/brain/intent", json=self.intent).json(), {"choice": 2})
        args, kwargs = client.post.await_args
        self.assertEqual(args[0], "https://api.groq.com/openai/v1/chat/completions")
        self.assertEqual(kwargs["headers"]["Authorization"], "Bearer test-only")
        body = kwargs["json"]
        self.assertEqual(body["model"], "openai/gpt-oss-20b")
        self.assertEqual(body["reasoning_effort"], "low")
        output_format = body["response_format"]["json_schema"]
        self.assertTrue(output_format["strict"])
        self.assertEqual(output_format["schema"]["properties"]["choice"]["enum"], [0, 1, 2])
