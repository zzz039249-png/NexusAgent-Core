"""Local long-term memory using ChromaDB with an offline fallback."""

from __future__ import annotations

import hashlib
import os
import re
from typing import Any, Dict, List, Optional

from loguru import logger

try:
    import chromadb
    CHROMA_AVAILABLE = True
except Exception:
    chromadb = None
    CHROMA_AVAILABLE = False


def _tokenize(text: str) -> List[str]:
    return re.findall(r"[A-Za-z0-9_\u4e00-\u9fff]+", text.lower())


class MemoryStore:
    def __init__(self, persist_dir: str, collection_name: str = "ops_memory") -> None:
        self.persist_dir = persist_dir
        self.collection_name = collection_name
        self._client = None
        self._collection = None
        self._fallback_records: List[Dict[str, Any]] = []

        if CHROMA_AVAILABLE:
            self._init_chroma()

    def _init_chroma(self) -> None:
        os.makedirs(self.persist_dir, exist_ok=True)
        try:
            self._client = chromadb.PersistentClient(path=self.persist_dir)
            self._collection = self._client.get_or_create_collection(
                name=self.collection_name,
                metadata={"description": "Multi-Agent Ops long-term memory"},
            )
            logger.info("[Memory] ChromaDB ready: %s", self.collection_name)
        except Exception as exc:
            logger.warning("[Memory] ChromaDB unavailable, fallback to in-memory store: %s", exc)
            self._client = None
            self._collection = None

    def _embed(self, text: str, dim: int = 64) -> List[float]:
        vector = [0.0] * dim
        for token in _tokenize(text):
            index = int(hashlib.sha256(token.encode("utf-8")).hexdigest(), 16) % dim
            vector[index] += 1.0
        norm = sum(v * v for v in vector) ** 0.5 or 1.0
        return [v / norm for v in vector]

    def store(self, text: str, metadata: Optional[Dict[str, Any]] = None, doc_id: Optional[str] = None) -> bool:
        metadata = metadata or {}
        doc_id = doc_id or f"mem_{len(self._fallback_records) + 1}"

        if self._collection is None:
            self._fallback_records.append({"id": doc_id, "text": text, "metadata": metadata})
            return True

        try:
            self._collection.add(
                ids=[doc_id],
                documents=[text],
                embeddings=[self._embed(text)],
                metadatas=[metadata],
            )
            return True
        except Exception as exc:
            logger.error("[Memory] store failed: %s", exc)
            return False

    def search(self, query: str, n_results: int = 5) -> List[Dict[str, Any]]:
        if self._collection is None:
            scored = []
            query_tokens = set(_tokenize(query))
            for record in self._fallback_records:
                record_tokens = set(_tokenize(record["text"]))
                score = len(query_tokens & record_tokens)
                if score:
                    scored.append({**record, "distance": float(1.0 / (score + 1))})
            return scored[:n_results]

        try:
            results = self._collection.query(query_embeddings=[self._embed(query)], n_results=n_results)
            matches: List[Dict[str, Any]] = []
            if results.get("documents"):
                for idx, doc in enumerate(results["documents"][0]):
                    matches.append(
                        {
                            "id": results["ids"][0][idx],
                            "text": doc,
                            "metadata": results["metadatas"][0][idx],
                            "distance": results["distances"][0][idx],
                        }
                    )
            return matches
        except Exception as exc:
            logger.error("[Memory] search failed: %s", exc)
            return []

    def get_stats(self) -> Dict[str, Any]:
        if self._collection is None:
            return {"status": "fallback", "count": len(self._fallback_records)}
        return {"status": "active", "count": self._collection.count(), "persist_dir": self.persist_dir}

    def clear(self) -> None:
        self._fallback_records.clear()
        if self._client and self._collection:
            self._client.delete_collection(self.collection_name)
            self._collection = self._client.get_or_create_collection(
                name=self.collection_name,
                metadata={"description": "Multi-Agent Ops long-term memory"},
            )
