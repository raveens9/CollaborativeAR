from __future__ import annotations

import random
from uuid import uuid4
from typing import List, Tuple


def classify_random(candidate_labels: List[str]) -> Tuple[str, float, str]:
    label = random.choice(candidate_labels)
    confidence = round(random.uniform(0.55, 0.95), 3)
    inference_id = str(uuid4())
    return label, confidence, inference_id
