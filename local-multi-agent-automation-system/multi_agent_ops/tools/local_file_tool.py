"""Local file utilities for reading, writing, and demo data generation."""

from __future__ import annotations

import csv
import os
import random
from pathlib import Path
from typing import Any, Dict, List

from loguru import logger

from config.settings import BASE_DIR, settings


def _resolve_path(file_path: str) -> str:
    if os.path.isabs(file_path):
        return file_path
    return os.path.join(BASE_DIR, file_path)


def read_file(file_path: str, encoding: str = "utf-8") -> Dict[str, Any]:
    path = _resolve_path(file_path)
    if not os.path.exists(path):
        return {"status": "not_found", "error": f"file not found: {path}"}

    with open(path, "r", encoding=encoding) as fh:
        content = fh.read()

    result: Dict[str, Any] = {
        "status": "success",
        "path": path,
        "size": os.path.getsize(path),
        "content": content,
    }

    if path.lower().endswith(".csv"):
        try:
            import pandas as pd

            df = pd.read_csv(path)
            result["parsed"] = {
                "rows": len(df),
                "columns": list(df.columns),
                "head": df.head(5).to_dict(orient="records"),
            }
        except Exception:
            result["parsed"] = _parse_csv_simple(content)

    return result


def write_file(file_path: str, content: str, encoding: str = "utf-8") -> Dict[str, Any]:
    path = _resolve_path(file_path)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding=encoding) as fh:
        fh.write(content)
    logger.info("[FileTool] wrote %s", path)
    return {"status": "success", "path": path, "size": os.path.getsize(path)}


def list_files(directory: str | None = None, pattern: str = "*") -> Dict[str, Any]:
    directory = directory or settings.data_dir
    path = _resolve_path(directory)
    if not os.path.exists(path):
        return {"status": "not_found", "files": []}

    import glob

    matched = glob.glob(os.path.join(path, pattern))
    files: List[Dict[str, Any]] = []
    for item in matched:
        if os.path.isfile(item):
            files.append({"name": os.path.basename(item), "path": item, "size": os.path.getsize(item)})
    return {"status": "success", "count": len(files), "files": files}


def generate_sample_data(seed: int = 42) -> str:
    """Generate local demo sales data at data/sales.csv."""

    random.seed(seed)
    try:
        import pandas as pd
    except Exception as exc:
        raise RuntimeError("pandas is required to generate demo data") from exc

    os.makedirs(settings.data_dir, exist_ok=True)

    categories = ["手机", "电脑", "耳机", "平板", "手表", "音箱", "键盘", "显示器"]
    channels = ["天猫", "京东", "拼多多", "抖音", "线下门店"]
    provinces = ["广东", "浙江", "江苏", "上海", "北京", "四川", "湖北", "福建"]
    phases = ["预热", "爆发", "返场"]

    rows = []
    for i in range(240):
        category = random.choice(categories)
        price = round(random.uniform(69, 6999), 2)
        quantity = random.randint(1, 40)
        total = round(price * quantity, 2)
        rows.append(
            {
                "order_id": f"ORD{2024000 + i}",
                "date": f"2024-{random.randint(1, 12):02d}-{random.randint(1, 28):02d}",
                "category": category,
                "product_name": f"{category}{random.choice(['A', 'B', 'C', 'D'])}{random.randint(100, 999)}",
                "price": price,
                "quantity": quantity,
                "total_amount": total,
                "channel": random.choice(channels),
                "province": random.choice(provinces),
                "user_level": random.choice(["新客", "普通会员", "VIP", "SVIP"]),
                "campaign_phase": random.choice(phases),
                "is_returned": random.choice([0, 0, 0, 1]),
            }
        )

    df = pd.DataFrame(rows)
    csv_path = os.path.join(settings.data_dir, "sales.csv")
    df.to_csv(csv_path, index=False, encoding="utf-8-sig")
    logger.info("[FileTool] generated sample data: %s", csv_path)
    return csv_path


def _parse_csv_simple(content: str) -> Dict[str, Any]:
    rows = list(csv.reader(content.splitlines()))
    return {
        "headers": rows[0] if rows else [],
        "rows": rows[1:6] if len(rows) > 1 else [],
        "total_rows": max(len(rows) - 1, 0),
    }
