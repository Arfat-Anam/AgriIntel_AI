
const PREDICTION_API = "http://127.0.0.1:5000/api/predict/spoilage";

const predictionForm = document.getElementById("predictionForm");
const predictionResult = document.getElementById("predictionResult");

if (predictionForm) {
    predictionForm.addEventListener("submit", async (event) => {
        event.preventDefault();

        const button = document.getElementById("predictBtn");
        button.disabled = true;
        button.textContent = "Analysing Shipment...";

        const formData = new FormData(predictionForm);
        const payload = {};

        for (const [key, value] of formData.entries()) {
            const numericFields = [
                "shipment_quantity_tonnes",
                "transit_duration_hours",
                "delay_hours",
                "ambient_temp_c",
                "temperature_exposure_c",
                "rainfall_mm"
            ];

            payload[key] = numericFields.includes(key)
                ? Number(value)
                : value;
        }

        predictionResult.innerHTML =
            "<p>Connecting to AgriIntel AI model...</p>";

        try {
            const response = await fetch(PREDICTION_API, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(payload)
            });

            const result = await response.json();

            if (!response.ok || !result.success) {
                throw new Error(result.error || "Prediction failed.");
            }

            const riskColor = result.risk_level === "High"
                ? "#ef6464"
                : result.risk_level === "Medium"
                    ? "#eab308"
                    : "#42d6a4";

            predictionResult.innerHTML = `
                <div class="panel">
                    <div class="panel-heading">
                        <div>
                            <h3>Prediction Results</h3>
                            <p>Random Forest Regression</p>
                        </div>
                        <span class="chart-label">AI GENERATED</span>
                    </div>

                    <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:18px;margin-top:20px;">

                        <div class="kpi-card">
                            <div class="kpi-top">Predicted Spoilage</div>
                            <h2>${Number(result.predicted_spoilage_pct).toFixed(2)}%</h2>
                        </div>

                        <div class="kpi-card">
                            <div class="kpi-top">Risk Classification</div>
                            <h2 style="color:${riskColor}">
                                ${result.risk_level}
                            </h2>
                        </div>

                        <div class="kpi-card">
                            <div class="kpi-top">Prediction Model</div>
                            <h2 style="font-size:18px;">Random Forest</h2>
                        </div>
                    </div>

                    <div class="notice" style="margin-top:20px;">
                        ${result.data_type || "Synthetic Demonstration Data"}
                        · Experimental prediction, not validated real-world performance.
                    </div>
                </div>
            `;

        } catch (error) {
            predictionResult.innerHTML = `
                <div class="notice">
                    Prediction Error: ${error.message}
                    <br>Check that the Flask backend is running on port 5000.
                </div>
            `;
        } finally {
            button.disabled = false;
            button.textContent = "Generate AI Prediction";
        }
    });
}
