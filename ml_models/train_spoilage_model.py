
import os
import csv
import json
import joblib

from sklearn.model_selection import train_test_split
from sklearn.feature_extraction import DictVectorizer
from sklearn.pipeline import Pipeline
from sklearn.ensemble import RandomForestRegressor
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

DATA_PATH = os.path.join(BASE_DIR, "datasets", "shipment_risk.csv")
MODEL_DIR = os.path.dirname(os.path.abspath(__file__))

MODEL_PATH = os.path.join(MODEL_DIR, "spoilage_model.joblib")
METRICS_PATH = os.path.join(MODEL_DIR, "spoilage_metrics.json")

NUMERIC_FEATURES = [
    "shipment_quantity_tonnes",
    "transit_duration_hours",
    "delay_hours",
    "ambient_temp_c",
    "temperature_exposure_c",
    "rainfall_mm"
]

CATEGORICAL_FEATURES = [
    "product_category",
    "product_type",
    "weather_condition",
    "cooling_availability"
]

TARGET = "estimated_spoilage_pct"

# Load CSV without pandas
X = []
y = []

with open(DATA_PATH, "r", encoding="utf-8-sig", newline="") as file:
    reader = csv.DictReader(file)

    for row in reader:
        features = {}

        for column in NUMERIC_FEATURES:
            features[column] = float(row[column])

        for column in CATEGORICAL_FEATURES:
            features[column] = row[column] or "Unknown"

        X.append(features)
        y.append(float(row[TARGET]))

# Split dataset
X_train, X_test, y_train, y_test = train_test_split(
    X, y, test_size=0.20, random_state=42
)

# Build model
model = Pipeline([
    ("vectorizer", DictVectorizer(sparse=False)),
    ("regressor", RandomForestRegressor(
        n_estimators=200,
        max_depth=12,
        min_samples_split=4,
        random_state=42,
        n_jobs=-1
    ))
])

# Train
print("Training AgriIntel AI Spoilage Model...")
model.fit(X_train, y_train)

# Evaluate
predictions = model.predict(X_test)

mae = mean_absolute_error(y_test, predictions)
rmse = mean_squared_error(y_test, predictions) ** 0.5
r2 = r2_score(y_test, predictions)

# Save model
joblib.dump(model, MODEL_PATH)

metrics = {
    "model": "Random Forest Regression",
    "dataset": "Synthetic Demonstration Data",
    "total_records": len(X),
    "training_records": len(X_train),
    "testing_records": len(X_test),
    "mae": round(float(mae), 4),
    "rmse": round(float(rmse), 4),
    "r2_score": round(float(r2), 4)
}

with open(METRICS_PATH, "w", encoding="utf-8") as file:
    json.dump(metrics, file, indent=4)

print("\nAGRIINTEL AI - MODEL RESULTS")
print("--------------------------------")
print("Total records:", len(X))
print("Training records:", len(X_train))
print("Testing records:", len(X_test))
print("MAE:", round(mae, 4))
print("RMSE:", round(rmse, 4))
print("R2 Score:", round(r2, 4))
print("\nModel saved:", MODEL_PATH)
print("Metrics saved:", METRICS_PATH)
print("\nTRAINING COMPLETED SUCCESSFULLY!")
