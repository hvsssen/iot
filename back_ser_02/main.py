from fastapi import FastAPI
import paho.mqtt.client as mqtt
import threading
import json
import math
import time
from paho.mqtt.client import CallbackAPIVersion
import atexit

app = FastAPI(title="Health Calculation Service")

BROKER = "localhost"
PORT = 1883
SUB_TOPIC = "health/watch1/metrics"
PUB_TOPIC = "health/score"

# MQTT client global
mqtt_client = mqtt.Client(client_id="health_service", callback_api_version=CallbackAPIVersion.VERSION2)

# Connect to broker and start loop
mqtt_client.connect(BROKER, PORT)
mqtt_client.loop_start()

# Cleanup on exit
def cleanup():
    mqtt_client.loop_stop()
    mqtt_client.disconnect()
atexit.register(cleanup)

def compute_health(heart_rate: float, spo2: float, temperature: float) -> float:
    hr_score = math.exp(-abs(heart_rate - 75) / 15)
    spo2_score = math.exp(-abs(spo2 - 98) / 2)
    temp_score = math.exp(-abs(temperature - 37) / 0.5)
    health = (0.4 * hr_score) + (0.4 * spo2_score) + (0.2 * temp_score)
    return round(health, 3)

def on_message(client, userdata, msg):
    data = json.loads(msg.payload.decode())
    hr = data.get("heart_rate", 70)
    spo2 = data.get("spo2", 98)
    temperature = data.get("temperature", 37.0)
    health = compute_health(hr, spo2, temperature)
    result = {"id": data.get("id"), "health": health, "ts": time.time()}
    print("Computed at service 2:", result)
    # Publish the result using the **already connected client**
    mqtt_client.publish(PUB_TOPIC, json.dumps(result))

def start_mqtt():
    mqtt_client.subscribe(SUB_TOPIC)
    mqtt_client.on_message = on_message

@app.on_event("startup")
def startup_event():
    threading.Thread(target=start_mqtt, daemon=True).start()

@app.get("/status")
def status():
    return {"status": "Health calculator running"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8002)
