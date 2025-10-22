from fastapi import FastAPI, Request
import json
import paho.mqtt.client as mqtt
from paho.mqtt.client import CallbackAPIVersion
import atexit

BROKER = "localhost"
PORT = 1883
TOPIC = "health/watch1/metrics"

app = FastAPI()

# MQTT client to forward messages to the broker
mqtt_client = mqtt.Client(client_id="api_gateway_publisher", callback_api_version=CallbackAPIVersion.VERSION2)
mqtt_client.connect(BROKER, PORT)
mqtt_client.loop_start()

# Cleanup on exit to avoid warning
def cleanup():
    mqtt_client.loop_stop()
    mqtt_client.disconnect()

atexit.register(cleanup)

@app.post("/forward")
async def forward_to_broker(request: Request):
    """
    Receives data from Watch and publishes to MQTT broker
    """
    try:
        payload = await request.json()
    except Exception as e:
        return {"error": f"Invalid JSON: {e}"}

    mqtt_client.publish(TOPIC, json.dumps(payload))
    print(f"Forwarded to broker: {payload}")

    return {"status": "forwarded"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8001)