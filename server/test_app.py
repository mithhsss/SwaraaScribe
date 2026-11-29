import os
import unittest
from unittest.mock import AsyncMock, patch

from fastapi import HTTPException
from fastapi.testclient import TestClient

from server.app import app


class BrainTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.intent = {"transcript": "I'd like the second one", "candidates": ["Select A", "Select B"]}

    @patch.dict(os.environ, {"XAI_API_KEY": ""})
    def test_no_key(self):
        self.assertEqual(self.client.get("/api/brain/status").json(), {"configured": False})
        self.assertEqual(self.client.post("/api/brain/intent", json=self.intent).json(), {"choice": 0})
        response = self.client.post("/api/brain/lesson", json={"message": "Teach me fractions", "history": []})
        self.assertEqual(response.status_code, 503)
        self.assertEqual(response.json(), {"detail": "key_missing"})

    @patch.dict(os.environ, {"XAI_API_KEY": "test-only"})
    @patch("server.app.grok", new_callable=AsyncMock)
    def test_intent_validates_before_returning(self, grok):
        for output, choice in [('{"choice":2}', 2), ('{"choice":3}', 0), ('{"choice":"2"}', 0),
                               ('{"choice":2,"action":"submit"}', 0), ('invalid', 0)]:
            with self.subTest(output=output):
                grok.return_value = output
                self.assertEqual(self.client.post("/api/brain/intent", json=self.intent).json(), {"choice": choice})
        grok.side_effect = HTTPException(503, "quota_unavailable")
        self.assertEqual(self.client.post("/api/brain/intent", json=self.intent).json(), {"choice": 0})

    @patch.dict(os.environ, {"XAI_API_KEY": "test-only"})
    @patch("server.app.grok", new_callable=AsyncMock)
    def test_lesson_validates_plain_reply(self, grok):
        request = {"message": "Teach me fractions", "history": []}
        grok.return_value = '{"reply":"What does one half mean to you?"}'
        response = self.client.post("/api/brain/lesson", json=request)
        self.assertEqual(response.json(), {"reply": "What does one half mean to you?"})
        grok.return_value = '{"reply":"","choice":1}'
        self.assertEqual(self.client.post("/api/brain/lesson", json=request).status_code, 503)
