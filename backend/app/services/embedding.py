"""
Embedding provider abstraction.
Supports: local (sentence-transformers multilingual) | openai
Falls back gracefully if provider fails.
"""
from __future__ import annotations
import asyncio
import logging
from typing import List, Optional
import numpy as np
from app.config import get_settings

logger = logging.getLogger(__name__)
settings = get_settings()

_local_model = None

def _get_local_model():
    global _local_model
    if _local_model is None:
        from sentence_transformers import SentenceTransformer
        _local_model = SentenceTransformer("paraphrase-multilingual-MiniLM-L12-v2")
    return _local_model


async def get_embedding(text: str) -> Optional[List[float]]:
    """Return 384-dim embedding. Falls back to None on failure."""
    try:
        if settings.EMBEDDING_PROVIDER == "openai" and settings.OPENAI_API_KEY:
            return await _openai_embed(text)
        return await _local_embed(text)
    except Exception as e:
        logger.error(f"Embedding failed: {e}")
        return None


async def _local_embed(text: str) -> List[float]:
    loop = asyncio.get_event_loop()
    model = await loop.run_in_executor(None, _get_local_model)
    vec = await loop.run_in_executor(None, lambda: model.encode(text, normalize_embeddings=True))
    return vec.tolist()


async def _openai_embed(text: str) -> List[float]:
    import openai
    client = openai.AsyncOpenAI(api_key=settings.OPENAI_API_KEY)
    resp = await client.embeddings.create(model="text-embedding-3-small", input=text[:8000])
    vec = np.array(resp.data[0].embedding[:384], dtype=np.float32)
    vec = vec / (np.linalg.norm(vec) + 1e-9)
    return vec.tolist()


def cosine_similarity(a: List[float], b: List[float]) -> float:
    if not a or not b or len(a) != len(b):
        return 0.0
    va, vb = np.array(a, dtype=np.float32), np.array(b, dtype=np.float32)
    denom = np.linalg.norm(va) * np.linalg.norm(vb)
    if denom < 1e-9:
        return 0.0
    return float(np.dot(va, vb) / denom)
