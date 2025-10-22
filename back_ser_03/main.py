import asyncio
from fastapi import FastAPI, WebSocket
import paho.mqtt.client as mqtt
import threading
import json
from paho.mqtt.client import CallbackAPIVersion
import atexit

app = FastAPI(title="Visualization Service")

def binary_classifier(x: float, threshold: float = 0.5) -> int:
    return 1 if x >= threshold else 0

latest_data = {"1": 0, "2": 0}

# MQTT global client
mqtt_client = mqtt.Client(client_id="visual_service", callback_api_version=CallbackAPIVersion.VERSION2)
mqtt_client.connect("localhost", 1883)
mqtt_client.loop_start()

def cleanup():
    mqtt_client.loop_stop()
    mqtt_client.disconnect()

atexit.register(cleanup)

def on_message(client, userdata, msg):
    global latest_data
    data = json.loads(msg.payload.decode())
    
    # Récupère la valeur "health" uniquement
    health_value = data.get("health", 0)
    
    latest_data["1"] = health_value
    b = health_value + 0.19
    latest_data["2"] = binary_classifier(b)
    print("Visual:", latest_data)

def start_mqtt():
    mqtt_client.subscribe("health/score")
    mqtt_client.on_message = on_message

@app.on_event("startup")
def startup_event():
    threading.Thread(target=start_mqtt, daemon=True).start()

@app.get("/latest")
def get_latest():
    return latest_data or {"message": "No data yet"}

@app.websocket("/ws")
async def websocket_endpoint(websocket: WebSocket):
    await websocket.accept()
    while True:
        if latest_data:
            await websocket.send_json(latest_data)
        await asyncio.sleep(2)

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8005)
