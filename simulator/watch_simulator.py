import time
import json
import random
import requests

API_GATEWAY_URL = "http://localhost:8001/forward"  # API Gateway endpoint

while True:
    data = {
        "timestamp": time.strftime("%Y-%m-%d %H:%M:%S"),
        "heart_rate": random.randint(60, 120),
        "spo2": random.randint(90, 100),
        "temperature": round(random.uniform(36.0, 38.0), 1)
    }
    response = requests.post(API_GATEWAY_URL, json=data)
    print(f"Sent to API Gateway: {data}, response: {response.json()}")
    time.sleep(3)
