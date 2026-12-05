
from flask import Flask, jsonify, request
from flask_cors import CORS
from datetime import datetime
import os
import joblib
import json

app = Flask(__name__)
CORS(app)

# Project paths
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

MODEL_PATH = os.path.join(
    BASE_DIR, "ml_models", "spoilage_model.joblib"
)

METRICS_PATH = os.path.join(
    BASE_DIR, "ml_models", "spoilage_metrics.json"
)

# Load trained model
model = joblib.load(MODEL_PATH)


@app.route("/")
def home():
    return jsonify({
        "project": "AgriIntel AI",
        "message": "Agriculture Supply Chain & Financial Intelligence System",
        "status": "Running successfully",
        "version": "1.0.0"
    })


@app.route("/api/health")
def health():
    return jsonify({
        "status": "healthy",
        "project": "AgriIntel AI",
        "timestamp": datetime.now().isoformat()
    })


@app.route("/api/modules")
def modules():
    return jsonify({
        "modules": [
            "Intelligence Overview",
            "AI Prediction Center",
            "Supply Chain Intelligence",
            "Financial Intelligence",
            "Decision Simulator",
            "Data Management"
        ]
    })


@app.route("/api/model/metrics")
def model_metrics():
    with open(METRICS_PATH, "r", encoding="utf-8") as file:
        metrics = json.load(file)

    return jsonify(metrics)


@app.route("/api/predict/spoilage", methods=["POST"])
def predict_spoilage():

    data = request.get_json(silent=True)

    if not data:
        return jsonify({"error": "Please provide shipment data."}), 400

    numeric_fields = [
        "shipment_quantity_tonnes",
        "transit_duration_hours",
        "delay_hours",
        "ambient_temp_c",
        "temperature_exposure_c",
        "rainfall_mm"
    ]

    categorical_fields = [
        "product_category",
        "product_type",
        "weather_condition",
        "cooling_availability"
    ]

    try:
        features = {}

        for field in numeric_fields:
            features[field] = float(data[field])

        for field in categorical_fields:
            features[field] = str(data[field])

        prediction = float(model.predict([features])[0])
        prediction = max(0.0, min(100.0, prediction))

        if prediction < 2:
            risk = "Low"
        elif prediction < 8:
            risk = "Medium"
        else:
            risk = "High"

        return jsonify({
            "success": True,
            "predicted_spoilage_pct": round(prediction, 2),
            "risk_level": risk,
            "model": "Random Forest Regression",
            "data_type": "Synthetic Demonstration Data",
            "message": "Prediction generated successfully."
        })

    except KeyError as error:
        return jsonify({
            "error": f"Missing required field: {error.args[0]}"
        }), 400

    except (ValueError, TypeError):
        return jsonify({
            "error": "Numeric fields must contain valid numbers."
        }), 400

    except Exception as error:
        return jsonify({
            "error": str(error)
        }), 500


if __name__ == "__main__":
    app.run(debug=True, port=5000)
