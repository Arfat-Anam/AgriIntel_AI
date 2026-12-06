
/* =========================================================
   AGRIINTEL AI — COMPLETE FRONTEND APPLICATION
   Updated for Vercel + Local Flask
   CSV Datasets + Financial Analytics + ML Prediction
   Decision Simulator + Company CSV Customization
========================================================= */

// Local development uses Flask port 5000.
// Vercel deployment uses same-origin /api routes.
const API_BASE = ["localhost", "127.0.0.1"].includes(location.hostname)
    ? "http://127.0.0.1:5000"
    : "";

// IMPORTANT: CSV files must exist inside frontend/datasets/
const DATA_FILES = {
    financial: "./datasets/company_financials.csv",
    shipment: "./datasets/shipment_risk.csv",
    transport: "./datasets/transport_route.csv",
    weather: "./datasets/weather_monthly.csv",
    scenarios: "./datasets/scenario_assumptions.csv"
};

const appData = {
    financial: [],
    shipment: [],
    transport: [],
    weather: [],
    scenarios: []
};

let routeMap = null;
let customizedCompanyCSV = [];
let customizedCSVHeaders = [];

// =========================================================
// 1. HELPERS
// =========================================================

const $ = id => document.getElementById(id);

function number(value, fallback = 0) {
    if (value === null || value === undefined || value === "") {
        return fallback;
    }

    const result = Number(value);
    return Number.isFinite(result) ? result : fallback;
}

function formatNumber(value, decimals = 2) {
    return number(value).toLocaleString("en-PK", {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals
    });
}

function unique(values) {
    return [...new Set(values.filter(value =>
        value !== null &&
        value !== undefined &&
        String(value).trim() !== ""
    ))];
}

function sum(values) {
    return values.reduce((total, value) => total + number(value), 0);
}

function average(values) {
    const valid = values
        .map(value => Number(value))
        .filter(Number.isFinite);

    if (!valid.length) return 0;

    return sum(valid) / valid.length;
}

function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

function setText(id, value) {
    const element = $(id);
    if (element) element.textContent = value;
}

function setHTML(id, html) {
    const element = $(id);
    if (element) element.innerHTML = html;
}

// FIX: This function was missing in the previous script.
// It prevents errors when datasets are empty.

function emptyChart(id) {
    const element = $(id);

    if (!element) return;

    if (typeof Plotly !== "undefined") {
        Plotly.purge(element);
    }

    element.innerHTML = `
        <div style="
            display:flex;
            align-items:center;
            justify-content:center;
            min-height:220px;
            height:100%;
            text-align:center;
            color:#91a2bb;
            font-size:13px;
            padding:20px;
        ">
            No dataset available for this visualization.
        </div>
    `;
}

// =========================================================
// 2. CSV PARSER AND DATA LOADING
// =========================================================

function parseCSV(text) {
    const rows = [];
    let row = [];
    let value = "";
    let insideQuotes = false;

    for (let i = 0; i < text.length; i++) {
        const char = text[i];
        const next = text[i + 1];

        if (char === '"' && insideQuotes && next === '"') {
            value += '"';
            i++;
        } else if (char === '"') {
            insideQuotes = !insideQuotes;
        } else if (char === "," && !insideQuotes) {
            row.push(value.trim());
            value = "";
        } else if (
            (char === "\n" || char === "\r") &&
            !insideQuotes
        ) {
            if (char === "\r" && next === "\n") i++;

            row.push(value.trim());

            if (row.some(cell => cell !== "")) {
                rows.push(row);
            }

            row = [];
            value = "";
        } else {
            value += char;
        }
    }

    row.push(value.trim());

    if (row.some(cell => cell !== "")) {
        rows.push(row);
    }

    if (rows.length < 2) return [];

    const headers = rows[0].map(header =>
        header.replace(/^\uFEFF/, "").trim()
    );

    return rows.slice(1).map(cells => {
        const record = {};

        headers.forEach((header, index) => {
            record[header] = cells[index] ?? "";
        });

        return record;
    });
}

async function loadCSV(path) {
    const response = await fetch(path, {
        cache: "no-store"
    });

    if (!response.ok) {
        throw new Error(
            `Unable to load ${path}. HTTP ${response.status}`
        );
    }

    const text = await response.text();

    if (!text.trim()) {
        throw new Error(`Dataset is empty: ${path}`);
    }

    return parseCSV(text);
}

async function loadAllData() {
    setText("dataStatus", "Loading datasets...");

    const keys = [
        "financial",
        "shipment",
        "transport",
        "weather",
        "scenarios"
    ];

    const results = await Promise.allSettled(
        keys.map(key => loadCSV(DATA_FILES[key]))
    );

    let loaded = 0;

    results.forEach((result, index) => {
        const key = keys[index];

        if (result.status === "fulfilled") {
            appData[key] = result.value;

            if (result.value.length > 0) {
                loaded++;
                console.log(
                    `${key} dataset loaded: ${result.value.length} records`
                );
            } else {
                console.warn(`${key} dataset contains no records.`);
            }
        } else {
            appData[key] = [];

            console.error(
                `Dataset loading error: ${key}`,
                result.reason
            );
        }
    });

    setText(
        "dataStatus",
        `${loaded} of ${keys.length} datasets loaded successfully.`
    );

    renderAllModules();
    renderDatasetStatus();

    return loaded;
}

// =========================================================
// 3. THEME
// =========================================================

function initTheme() {
    const toggle = $("themeToggle");

    let saved = null;

    try {
        saved = localStorage.getItem("agriintel-theme");
    } catch (error) {
        console.warn("Theme storage unavailable.", error);
    }

    if (saved === "light") {
        document.body.classList.add("light");
    }

    updateThemeButton();

    toggle?.addEventListener("click", () => {
        document.body.classList.toggle("light");

        try {
            localStorage.setItem(
                "agriintel-theme",
                document.body.classList.contains("light")
                    ? "light"
                    : "dark"
            );
        } catch (error) {
            console.warn("Unable to save theme preference.", error);
        }

        updateThemeButton();

        // Update Plotly chart colors after theme change.
        setTimeout(() => {
            renderAllModules();
        }, 100);
    });
}

function updateThemeButton() {
    const toggle = $("themeToggle");

    if (!toggle) return;

    toggle.textContent = document.body.classList.contains("light")
        ? "☾ Dark Mode"
        : "☀ Light Mode";
}

// =========================================================
// 4. NAVIGATION
// =========================================================

function initNavigation() {
    const links = document.querySelectorAll(".nav-link");
    const sections = document.querySelectorAll(".page-section");

    function activate(sectionId) {
        sections.forEach(section => {
            section.classList.toggle(
                "active",
                section.id === sectionId
            );
        });

        links.forEach(link => {
            link.classList.toggle(
                "active",
                link.getAttribute("href") === `#${sectionId}`
            );
        });

        if (sectionId === "transport" && routeMap) {
            setTimeout(() => {
                routeMap.invalidateSize();
            }, 200);
        }

        history.replaceState(null, "", `#${sectionId}`);

        // Resize visible charts after navigation.
        setTimeout(() => {
            if (typeof Plotly !== "undefined") {
                document.querySelectorAll(".js-plotly-plot")
                    .forEach(chart => {
                        try {
                            Plotly.Plots.resize(chart);
                        } catch (error) {
                            console.warn("Chart resize skipped.", error);
                        }
                    });
            }
        }, 200);
    }

    links.forEach(link => {
        link.addEventListener("click", event => {
            event.preventDefault();

            const id = link.getAttribute("href").slice(1);

            if ($(id)) activate(id);
        });
    });

    const requested = location.hash.slice(1);

    activate($(requested) ? requested : "overview");
}

// =========================================================
// 5. CHART HELPERS
// =========================================================

function getChartTextColor() {
    return document.body.classList.contains("light")
        ? "#334155"
        : "#91a2bb";
}

function getChartGridColor() {
    return document.body.classList.contains("light")
        ? "rgba(100,116,139,0.18)"
        : "rgba(148,163,184,0.10)";
}

function getChartLayout(layout = {}) {
    return {
        paper_bgcolor: "rgba(0,0,0,0)",
        plot_bgcolor: "rgba(0,0,0,0)",

        font: {
            color: getChartTextColor(),
            family: "Inter, sans-serif"
        },

        margin: {
            t: 45,
            r: 20,
            b: 75,
            l: 55,
            ...(layout.margin || {})
        },

        xaxis: {
            gridcolor: getChartGridColor(),
            zerolinecolor: getChartGridColor(),
            ...(layout.xaxis || {})
        },

        yaxis: {
            gridcolor: getChartGridColor(),
            zerolinecolor: getChartGridColor(),
            ...(layout.yaxis || {})
        },

        legend: {
            orientation: "h",
            y: -0.25,
            ...(layout.legend || {})
        },

        autosize: true,
        ...layout
    };
}

const chartConfig = {
    responsive: true,
    displayModeBar: false
};

function drawChart(id, traces, layout = {}) {
    const element = $(id);

    if (!element) return;

    if (typeof Plotly === "undefined") {
        console.error("Plotly library is not available.");
        return;
    }

    if (!traces || !traces.length) {
        emptyChart(id);
        return;
    }

    const parent = element.closest(".chart-container");

    const chartHeight = window.innerWidth <= 760
        ? 270
        : 310;

    if (parent) {
        parent.style.height = `${chartHeight}px`;
        parent.style.minHeight = `${chartHeight}px`;
    }

    const finalLayout = getChartLayout({
        ...layout,
        autosize: true,
        height: chartHeight
    });

    try {
        Plotly.react(
            element,
            traces,
            finalLayout,
            chartConfig
        );
    } catch (error) {
        console.error(`Chart rendering error: ${id}`, error);
    }
}

function companyNames() {
    return unique(
        appData.financial.map(row => row.company_name)
    ).sort((a, b) => a.localeCompare(b));
}

function latestFinancialRows() {
    return companyNames().map(company => {
        const rows = appData.financial
            .filter(row => row.company_name === company)
            .sort((a, b) => number(b.year) - number(a.year));

        return rows[0];
    }).filter(Boolean);
}

// =========================================================
// 6. DROPDOWNS — COMPANY AND PRODUCT
// =========================================================

function populateScenarioDropdowns() {
    const companySelect = $("scenarioCompany");
    const productSelect = $("scenarioProduct");

    const companies = companyNames();

    const products = unique(
        appData.shipment.map(row => row.product_type)
    ).sort((a, b) => a.localeCompare(b));

    if (companySelect) {
        const previous = companySelect.value;

        companySelect.innerHTML = `
            <option value="">Select Company</option>
            ${companies.map(company => `
                <option value="${escapeHTML(company)}">
                    ${escapeHTML(company)}
                </option>
            `).join("")}
        `;

        if (companies.includes(previous)) {
            companySelect.value = previous;
        }
    }

    if (productSelect) {
        const previous = productSelect.value;

        productSelect.innerHTML = `
            <option value="">Select Product Type</option>
            ${products.map(product => `
                <option value="${escapeHTML(product)}">
                    ${escapeHTML(product)}
                </option>
            `).join("")}
        `;

        if (products.includes(previous)) {
            productSelect.value = previous;
        }
    }

    const predictionProduct = $("product_type");

    if (predictionProduct && products.length) {
        const previous = predictionProduct.value;

        predictionProduct.innerHTML = `
            <option value="">Select Product Type</option>
            ${products.map(product => `
                <option value="${escapeHTML(product)}">
                    ${escapeHTML(product)}
                </option>
            `).join("")}
        `;

        if (products.includes(previous)) {
            predictionProduct.value = previous;
        }
    }
}

// =========================================================
// 7. OVERVIEW
// =========================================================

function renderOverview() {
    const financial = latestFinancialRows();
    const shipments = appData.shipment;

    setText("totalCompanies", companyNames().length);
    setText("totalShipments", shipments.length);

    setText(
        "averageSpoilage",
        `${formatNumber(
            average(shipments.map(row => row.estimated_spoilage_pct))
        )}%`
    );

    setText(
        "averageRisk",
        formatNumber(
            average(shipments.map(row => row.risk_score))
        )
    );

    if (!financial.length) {
        emptyChart("financialChart");
        emptyChart("industryChart");
        emptyChart("revenueChart");
        return;
    }

    drawChart("financialChart", [{
        x: financial.map(row => row.symbol),
        y: financial.map(row => number(row.revenue_pkr_bn)),
        type: "bar",
        name: "Revenue",
        marker: { color: "#38bdf8" }
    }], {
        title: { text: "Latest Company Revenue (PKR Billion)" },
        yaxis: { title: "PKR Billion" }
    });

    const sectors = {};

    financial.forEach(row => {
        const sector = row.industry_sector || "Other";

        sectors[sector] =
            (sectors[sector] || 0) +
            number(row.revenue_pkr_bn);
    });

    drawChart("industryChart", [{
        labels: Object.keys(sectors),
        values: Object.values(sectors),
        type: "pie",
        hole: 0.55
    }], {
        title: { text: "Industry Revenue Distribution" }
    });

    const years = unique(
        appData.financial.map(row => row.year)
    ).sort((a, b) => number(a) - number(b));

    const totals = years.map(year => ({
        year,

        revenue: sum(
            appData.financial
                .filter(row => row.year === year)
                .map(row => row.revenue_pkr_bn)
        )
    }));

    drawChart("revenueChart", [{
        x: totals.map(row => row.year),
        y: totals.map(row => row.revenue),
        type: "scatter",
        mode: "lines+markers",
        name: "Revenue",
        line: {
            color: "#42d6a4",
            width: 3
        }
    }], {
        title: { text: "Industry Revenue Trend" },
        yaxis: { title: "PKR Billion" }
    });
}

// =========================================================
// 8. COMPANY EXPLORER
// =========================================================

function renderCompanyExplorer() {
    const tbody = $("companyTableBody");

    if (!tbody) return;

    const rows = [...appData.financial]
        .sort((a, b) => number(b.year) - number(a.year));

    if (!rows.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="8">No company financial records available.</td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = rows.map(row => `
        <tr>
            <td>${escapeHTML(row.company_name)}</td>
            <td>${escapeHTML(row.symbol)}</td>
            <td>${escapeHTML(row.year)}</td>
            <td>${formatNumber(row.revenue_pkr_bn)}</td>
            <td>${formatNumber(row.net_profit_pkr_bn)}</td>
            <td>${formatNumber(row.eps_pkr)}</td>
            <td>${formatNumber(row.net_profit_margin_pct)}%</td>
            <td><span class="data-badge">Synthetic</span></td>
        </tr>
    `).join("");
}

// =========================================================
// 9. FINANCIAL ANALYTICS
// =========================================================

function renderFinancialAnalytics() {
    const rows = latestFinancialRows();

    setText("financialCompanyCount", rows.length);

    setText(
        "financialTotalRevenue",
        formatNumber(sum(rows.map(row => row.revenue_pkr_bn)))
    );

    setText(
        "financialTotalProfit",
        formatNumber(sum(rows.map(row => row.net_profit_pkr_bn)))
    );

    setText(
        "financialAverageMargin",
        `${formatNumber(
            average(rows.map(row => row.net_profit_margin_pct))
        )}%`
    );

    if (!rows.length) {
        emptyChart("financialRevenueChart");
        emptyChart("financialProfitChart");
        emptyChart("financialTrendChart");
        return;
    }

    drawChart("financialRevenueChart", [{
        x: rows.map(row => row.symbol),
        y: rows.map(row => number(row.revenue_pkr_bn)),
        type: "bar",
        name: "Revenue",
        marker: { color: "#38bdf8" }
    }], {
        title: { text: "Revenue by Company — Latest Year" },
        yaxis: { title: "PKR Billion" }
    });

    drawChart("financialProfitChart", [
        {
            x: rows.map(row => row.symbol),
            y: rows.map(row => number(row.net_profit_pkr_bn)),
            type: "bar",
            name: "Net Profit",
            marker: { color: "#42d6a4" }
        },
        {
            x: rows.map(row => row.symbol),
            y: rows.map(row => number(row.operating_profit_pkr_bn)),
            type: "bar",
            name: "Operating Profit",
            marker: { color: "#a78bfa" }
        }
    ], {
        title: { text: "Profitability Comparison" },
        barmode: "group",
        yaxis: { title: "PKR Billion" }
    });

    const symbols = unique(
        appData.financial.map(row => row.symbol)
    );

    const traces = symbols.map(symbol => {
        const companyRows = appData.financial
            .filter(row => row.symbol === symbol)
            .sort((a, b) => number(a.year) - number(b.year));

        return {
            x: companyRows.map(row => row.year),
            y: companyRows.map(row =>
                number(row.net_profit_margin_pct)
            ),
            type: "scatter",
            mode: "lines+markers",
            name: symbol
        };
    });

    drawChart("financialTrendChart", traces, {
        title: { text: "Net Profit Margin Trend" },
        xaxis: { title: "Year" },
        yaxis: { title: "Net Profit Margin (%)" }
    });
}

// =========================================================
// 10. COMPANY COMPARISON
// =========================================================

function renderComparison() {
    const rows = latestFinancialRows();
    const tbody = $("comparisonTableBody");

    if (tbody) {
        if (!rows.length) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="8">No comparison data available.</td>
                </tr>
            `;
        } else {
            tbody.innerHTML = rows.map(row => `
                <tr>
                    <td>${escapeHTML(row.company_name)}</td>
                    <td>${escapeHTML(row.symbol)}</td>
                    <td>${formatNumber(row.revenue_pkr_bn)}</td>
                    <td>${formatNumber(row.net_profit_pkr_bn)}</td>
                    <td>${formatNumber(row.net_profit_margin_pct)}%</td>
                    <td>${formatNumber(row.return_on_assets_pct)}%</td>
                    <td>${formatNumber(row.return_on_equity_pct)}%</td>
                    <td>${formatNumber(row.debt_to_assets_ratio)}</td>
                </tr>
            `).join("");
        }
    }

    if (!rows.length) {
        emptyChart("comparisonChart");
        return;
    }

    drawChart("comparisonChart", [
        {
            x: rows.map(row => row.symbol),
            y: rows.map(row => number(row.net_profit_margin_pct)),
            type: "bar",
            name: "Net Profit Margin"
        },
        {
            x: rows.map(row => row.symbol),
            y: rows.map(row => number(row.return_on_assets_pct)),
            type: "bar",
            name: "ROA"
        },
        {
            x: rows.map(row => row.symbol),
            y: rows.map(row => number(row.return_on_equity_pct)),
            type: "bar",
            name: "ROE"
        }
    ], {
        title: { text: "Financial Ratio Comparison" },
        barmode: "group",
        yaxis: { title: "Percentage (%)" }
    });
}

// =========================================================
// 11. TRANSPORT INTELLIGENCE
// =========================================================

function renderTransport() {
    const rows = appData.transport;

    if (!rows.length) {
        emptyChart("transportCostChart");
        emptyChart("transportTimeChart");
        return;
    }

    const routes = unique(
        rows.map(row => `${row.origin} → ${row.destination}`)
    );

    const cost = routes.map(route => average(
        rows.filter(row =>
            `${row.origin} → ${row.destination}` === route
        ).map(row => row.transport_cost_pkr)
    ));

    const time = routes.map(route => average(
        rows.filter(row =>
            `${row.origin} → ${row.destination}` === route
        ).map(row => row.actual_transit_hours)
    ));

    drawChart("transportCostChart", [{
        x: routes,
        y: cost,
        type: "bar",
        name: "Transport Cost",
        marker: { color: "#38bdf8" }
    }], {
        title: { text: "Estimated Transport Cost by Route" },
        yaxis: { title: "PKR" }
    });

    drawChart("transportTimeChart", [{
        x: routes,
        y: time,
        type: "bar",
        name: "Transit Time",
        marker: { color: "#a78bfa" }
    }], {
        title: { text: "Average Transit Time by Route" },
        yaxis: { title: "Hours" }
    });

    renderRouteMap();
}

function renderRouteMap() {
    const element = $("routeMap");

    if (!element || typeof L === "undefined") return;

    if (!routeMap) {
        routeMap = L.map("routeMap").setView(
            [30.85, 72.9],
            6
        );

        L.tileLayer(
            "https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",
            {
                attribution: "&copy; OpenStreetMap contributors"
            }
        ).addTo(routeMap);
    }

    routeMap.eachLayer(layer => {
        if (
            layer instanceof L.Marker ||
            layer instanceof L.Polyline
        ) {
            routeMap.removeLayer(layer);
        }
    });

    const places = [
        {
            name: "Multan",
            coords: [30.1575, 71.5249]
        },
        {
            name: "Lahore",
            coords: [31.5204, 74.3587]
        }
    ];

    places.forEach(place => {
        L.marker(place.coords)
            .addTo(routeMap)
            .bindPopup(place.name);
    });

    L.polyline(
        places.map(place => place.coords),
        {
            color: "#42d6a4",
            weight: 4,
            dashArray: "8, 8"
        }
    ).addTo(routeMap);

    routeMap.fitBounds(
        L.latLngBounds(
            places.map(place => place.coords)
        ),
        {
            padding: [30, 30]
        }
    );

    setTimeout(() => {
        routeMap.invalidateSize();
    }, 200);
}

// =========================================================
// 12. WEATHER INTELLIGENCE
// =========================================================

function renderWeather() {
    const rows = [...appData.weather].sort(
        (a, b) =>
            number(a.year) - number(b.year) ||
            number(a.month_number) - number(b.month_number)
    );

    if (!rows.length) {
        emptyChart("weatherChart");
        emptyChart("rainfallChart");
        return;
    }

    const cities = unique(rows.map(row => row.city));

    const temperatureTraces = cities.map(city => {
        const cityRows = rows.filter(row => row.city === city);

        return {
            x: cityRows.map(row =>
                `${row.month} ${row.year}`
            ),
            y: cityRows.map(row => number(row.avg_temp_c)),
            type: "scatter",
            mode: "lines+markers",
            name: city
        };
    });

    drawChart("weatherChart", temperatureTraces, {
        title: { text: "Average Temperature by City" },
        yaxis: { title: "Temperature (°C)" }
    });

    const rainfallTraces = cities.map(city => {
        const cityRows = rows.filter(row => row.city === city);

        return {
            x: cityRows.map(row =>
                `${row.month} ${row.year}`
            ),
            y: cityRows.map(row => number(row.rainfall_mm)),
            type: "bar",
            name: city
        };
    });

    drawChart("rainfallChart", rainfallTraces, {
        title: { text: "Monthly Rainfall" },
        barmode: "group",
        yaxis: { title: "Rainfall (mm)" }
    });
}

// =========================================================
// 13. RISK ANALYSIS
// =========================================================

function renderRisk() {
    const rows = appData.shipment;
    const tbody = $("riskTableBody");

    if (tbody) {
        if (!rows.length) {
            tbody.innerHTML = `
                <tr>
                    <td colspan="7">No shipment risk records available.</td>
                </tr>
            `;
        } else {
            tbody.innerHTML = rows.slice(0, 100).map(row => `
                <tr>
                    <td>${escapeHTML(row.shipment_id)}</td>
                    <td>${escapeHTML(row.product_category)}</td>
                    <td>
                        ${escapeHTML(row.origin)}
                        →
                        ${escapeHTML(row.destination)}
                    </td>
                    <td>${formatNumber(row.estimated_spoilage_pct)}%</td>
                    <td>${formatNumber(row.estimated_financial_exposure_pkr, 0)}</td>
                    <td>${formatNumber(row.risk_score)}</td>
                    <td>${escapeHTML(row.risk_category)}</td>
                </tr>
            `).join("");
        }
    }

    if (!rows.length) {
        emptyChart("riskChart");
        return;
    }

    const categories = ["Low", "Medium", "High"];

    const counts = categories.map(category =>
        rows.filter(row =>
            String(row.risk_category).toLowerCase() ===
            category.toLowerCase()
        ).length
    );

    drawChart("riskChart", [{
        labels: categories,
        values: counts,
        type: "pie",
        hole: 0.55,
        marker: {
            colors: [
                "#42d6a4",
                "#fbbf24",
                "#f87171"
            ]
        }
    }], {
        title: { text: "Shipment Risk Distribution" }
    });
}

// =========================================================
// 14. AI PREDICTION
// =========================================================

function initPrediction() {
    const form = $("predictionForm");

    form?.addEventListener("submit", async event => {
        event.preventDefault();

        const numericFields = [
            "shipment_quantity_tonnes",
            "transit_duration_hours",
            "delay_hours",
            "ambient_temp_c",
            "temperature_exposure_c",
            "rainfall_mm"
        ];

        const categoricalFields = [
            "product_category",
            "product_type",
            "weather_condition",
            "cooling_availability"
        ];

        const payload = {};

        numericFields.forEach(id => {
            payload[id] = number($(id)?.value);
        });

        categoricalFields.forEach(id => {
            payload[id] = $(id)?.value || "";
        });

        const button = $("predictBtn");
        const result = $("predictionResult");

        if (button) {
            button.disabled = true;
            button.textContent = "Analyzing...";
        }

        setHTML("predictionResult", `
            <div class="prediction-placeholder">
                AI model is analyzing your shipment...
            </div>
        `);

        try {
            const response = await fetch(
                `${API_BASE}/api/predict/spoilage`,
                {
                    method: "POST",
                    headers: {
                        "Content-Type": "application/json"
                    },
                    body: JSON.stringify(payload)
                }
            );

            const data = await response.json();

            if (!response.ok || !data.success) {
                throw new Error(
                    data.error ||
                    data.message ||
                    "Prediction failed."
                );
            }

            const risk = String(
                data.risk_level || ""
            ).toLowerCase();

            if (result) {
                result.innerHTML = `
                    <div class="prediction-result">
                        <h3>Prediction Completed</h3>

                        <div class="model-info-grid">
                            <div>
                                <span>Predicted Spoilage</span>
                                <strong>
                                    ${formatNumber(data.predicted_spoilage_pct)}%
                                </strong>
                            </div>

                            <div>
                                <span>Risk Level</span>
                                <strong class="risk-${escapeHTML(risk)}">
                                    ${escapeHTML(data.risk_level)}
                                </strong>
                            </div>

                            <div>
                                <span>ML Model</span>
                                <strong>${escapeHTML(data.model)}</strong>
                            </div>

                            <div>
                                <span>Dataset</span>
                                <strong>${escapeHTML(data.data_type)}</strong>
                            </div>
                        </div>

                        <p class="muted-note">
                            This demonstration model was trained using
                            synthetic data. Its outputs are not validated
                            real-world measurements.
                        </p>
                    </div>
                `;
            }

        } catch (error) {
            console.error("Prediction error:", error);

            setHTML("predictionResult", `
                <div class="prediction-result">
                    <h3>Prediction Unavailable</h3>

                    <p>${escapeHTML(error.message)}</p>

                    <p class="muted-note">
                        Check the Flask backend or deployed API connection.
                    </p>
                </div>
            `);
        } finally {
            if (button) {
                button.disabled = false;
                button.textContent = "Predict Spoilage";
            }
        }
    });
}

// =========================================================
// 15. MODEL METRICS
// =========================================================

async function loadModelMetrics() {
    const container = $("modelMetrics");

    if (!container) return;

    try {
        const response = await fetch(
            `${API_BASE}/api/model/metrics`,
            {
                cache: "no-store"
            }
        );

        if (!response.ok) {
            throw new Error("Metrics endpoint unavailable.");
        }

        const result = await response.json();
        const metrics = result.metrics || result;

        container.innerHTML = `
            <div class="model-info-grid">

                <div>
                    <span>Model</span>
                    <strong>
                        ${escapeHTML(
                            metrics.model || "Random Forest Regression"
                        )}
                    </strong>
                </div>

                <div>
                    <span>Total Records</span>
                    <strong>${formatNumber(metrics.total_records, 0)}</strong>
                </div>

                <div>
                    <span>Training Records</span>
                    <strong>${formatNumber(metrics.training_records, 0)}</strong>
                </div>

                <div>
                    <span>Testing Records</span>
                    <strong>${formatNumber(metrics.testing_records, 0)}</strong>
                </div>

                <div>
                    <span>MAE</span>
                    <strong>${formatNumber(metrics.mae, 4)}</strong>
                </div>

                <div>
                    <span>RMSE</span>
                    <strong>${formatNumber(metrics.rmse, 4)}</strong>
                </div>

                <div>
                    <span>R² Score</span>
                    <strong>${formatNumber(metrics.r2_score, 4)}</strong>
                </div>

            </div>

            <p class="muted-note">
                Metrics are calculated on synthetic demonstration data
                and do not establish real-world predictive accuracy.
            </p>
        `;

    } catch (error) {
        console.error("Metrics loading error:", error);

        container.innerHTML = `
            <p class="muted-note">
                Model metrics unavailable. Check the backend connection.
            </p>
        `;
    }
}

// =========================================================
// 16. DECISION SIMULATOR
// =========================================================

function initScenarioSimulator() {
    const form = $("scenarioForm");
    const reset = $("scenarioReset");

    form?.addEventListener("submit", event => {
        event.preventDefault();
        runScenario();
    });

    reset?.addEventListener("click", () => {
        setHTML("scenarioComparisonBody", "");

        setHTML("scenarioResult", `
            <div class="prediction-placeholder">
                Select a company and product to begin scenario analysis.
            </div>
        `);
    });
}

function runScenario() {
    const company = $("scenarioCompany")?.value || "";
    const product = $("scenarioProduct")?.value || "";

    const quantity = number($("scenarioQuantity")?.value);
    const productValue = number($("scenarioValue")?.value);
    const transit = number($("scenarioTransit")?.value);
    const distance = number($("scenarioTransportCost")?.value);
    const costPerKm = number($("scenarioCostPerKm")?.value);
    const userSpoilage = number($("scenarioSpoilage")?.value);
    const exposureTemp = number($("scenarioExposure")?.value);

    const weather = $("scenarioWeather")?.value || "Normal";
    const cooling = $("scenarioCooling")?.value || "No";
    const riskLevel = $("scenarioRiskLevel")?.value || "Medium";

    if (!company || !product) {
        showScenarioError(
            "Please select both a company and a product type."
        );
        return;
    }

    if (
        quantity <= 0 ||
        productValue <= 0 ||
        transit <= 0 ||
        distance <= 0 ||
        costPerKm < 0
    ) {
        showScenarioError(
            "Please enter valid positive values for quantity, product value, transit time and distance."
        );
        return;
    }

    const productRows = appData.shipment.filter(row =>
        String(row.product_type).toLowerCase() ===
        product.toLowerCase()
    );

    const datasetSpoilage = average(
        productRows.map(row => row.estimated_spoilage_pct)
    );

    const baselineSpoilage = productRows.length
        ? datasetSpoilage * 0.5 + userSpoilage * 0.5
        : userSpoilage;

    const weatherFactor = {
        Normal: 1,
        Hot: 1.25,
        Rainy: 1.15,
        Stormy: 1.35,
        Cold: 0.9
    }[weather] || 1;

    const coolingFactor = cooling === "Yes" ? 0.75 : 1;

    const riskFactor = {
        Low: 0.85,
        Medium: 1,
        High: 1.2
    }[riskLevel] || 1;

    const temperatureFactor = Math.max(
        0.85,
        Math.min(
            1.5,
            1 + ((exposureTemp - 25) * 0.012)
        )
    );

    const baseSpoilage = Math.max(
        0,
        Math.min(
            100,
            baselineSpoilage *
            weatherFactor *
            coolingFactor *
            riskFactor *
            temperatureFactor
        )
    );

    const baseTransportCost =
        distance * costPerKm * quantity;

    const strategies = [
        {
            name: "Normal Operations",
            transitMultiplier: 1,
            costMultiplier: 1,
            spoilageMultiplier: 1,
            coolingFeePerTonne: 0
        },
        {
            name: "Faster Transport",
            transitMultiplier: 0.8,
            costMultiplier: 1.2,
            spoilageMultiplier: 0.82,
            coolingFeePerTonne: 0
        },
        {
            name: "Additional Cooling",
            transitMultiplier: 1,
            costMultiplier: 1,
            spoilageMultiplier: 0.55,
            coolingFeePerTonne: 150
        }
    ];

    const results = strategies.map(strategy => {
        const adjustedTransit =
            transit * strategy.transitMultiplier;

        const adjustedSpoilage = Math.max(
            0,
            Math.min(
                100,
                baseSpoilage * strategy.spoilageMultiplier
            )
        );

        const transportCost =
            baseTransportCost * strategy.costMultiplier;

        const coolingCost =
            strategy.coolingFeePerTonne * quantity;

        const totalCost = transportCost + coolingCost;

        const estimatedLoss =
            productValue * adjustedSpoilage / 100;

        const totalExposure = totalCost + estimatedLoss;

        return {
            ...strategy,
            transit: adjustedTransit,
            spoilage: adjustedSpoilage,
            totalCost,
            estimatedLoss,
            exposure: totalExposure
        };
    });

    const baseline = results[0];

    const best = results.reduce((currentBest, current) =>
        current.exposure < currentBest.exposure
            ? current
            : currentBest
    );

    const improvement = baseline.exposure - best.exposure;

    setHTML(
        "scenarioComparisonBody",
        results.map(row => `
            <tr>
                <td>${escapeHTML(row.name)}</td>
                <td>${formatNumber(row.transit)} hrs</td>
                <td>${formatNumber(row.spoilage)}%</td>
                <td>${formatNumber(row.totalCost, 0)}</td>
                <td>${formatNumber(row.estimatedLoss, 0)}</td>
                <td>${formatNumber(row.exposure, 0)}</td>
            </tr>
        `).join("")
    );

    setHTML("scenarioResult", `
        <div class="prediction-result">

            <h3>Scenario Analysis Completed</h3>

            <div class="model-info-grid">

                <div>
                    <span>Selected Company</span>
                    <strong>${escapeHTML(company)}</strong>
                </div>

                <div>
                    <span>Selected Product</span>
                    <strong>${escapeHTML(product)}</strong>
                </div>

                <div>
                    <span>Recommended Strategy</span>
                    <strong>${escapeHTML(best.name)}</strong>
                </div>

                <div>
                    <span>Estimated Spoilage</span>
                    <strong>${formatNumber(best.spoilage)}%</strong>
                </div>

                <div>
                    <span>Total Estimated Exposure</span>
                    <strong>PKR ${formatNumber(best.exposure, 0)}</strong>
                </div>

                <div>
                    <span>Exposure Reduction vs Normal</span>
                    <strong>
                        PKR ${formatNumber(Math.max(0, improvement), 0)}
                    </strong>
                </div>

            </div>

            <p class="muted-note">
                This is an assumption-based scenario comparison,
                not an ML prediction. The selected company identifies
                the scenario context; company-specific financial
                statements are not used to train or validate this simulator.
            </p>

        </div>
    `);
}

function showScenarioError(message) {
    setHTML("scenarioResult", `
        <div class="prediction-result">
            <h3>Check Scenario Inputs</h3>
            <p>${escapeHTML(message)}</p>
        </div>
    `);
}

// =========================================================
// 17. DATA MANAGEMENT — EXISTING DATASETS
// =========================================================

function renderDatasetStatus() {
    const tbody = $("datasetStatusBody");

    if (!tbody) return;

    const datasets = [
        ["Company Financials", "financial"],
        ["Shipment Risk", "shipment"],
        ["Transport Routes", "transport"],
        ["Weather Records", "weather"],
        ["Scenario Assumptions", "scenarios"]
    ];

    tbody.innerHTML = datasets.map(([name, key]) => {
        const count = appData[key].length;

        return `
            <tr>
                <td>${escapeHTML(name)}</td>
                <td>${formatNumber(count, 0)}</td>
                <td>
                    <span class="data-badge">
                        ${count ? "Loaded" : "Unavailable"}
                    </span>
                </td>
                <td>Synthetic Demonstration Data</td>
            </tr>
        `;
    }).join("");
}

function renderDataExplorer() {
    const tbody = $("dataTableBody");

    if (!tbody) return;

    if (!appData.shipment.length) {
        tbody.innerHTML = `
            <tr>
                <td colspan="7">No shipment records available.</td>
            </tr>
        `;
        return;
    }

    tbody.innerHTML = appData.shipment
        .slice(0, 100)
        .map(row => `
            <tr>
                <td>${escapeHTML(row.shipment_id)}</td>
                <td>${escapeHTML(row.product_type)}</td>
                <td>${formatNumber(row.shipment_quantity_tonnes)}</td>
                <td>${formatNumber(row.transit_duration_hours)}</td>
                <td>${formatNumber(row.estimated_spoilage_pct)}%</td>
                <td>${escapeHTML(row.risk_category)}</td>
                <td>Synthetic</td>
            </tr>
        `).join("");
}

function initDataManagement() {
    $("refreshData")?.addEventListener(
        "click",
        async event => {
            const button = event.currentTarget;

            button.disabled = true;
            button.textContent = "Refreshing...";

            try {
                await loadAllData();
            } finally {
                button.disabled = false;
                button.textContent = "Refresh Datasets";
            }
        }
    );
}

// =========================================================
// 18. COMPANY CSV UPLOAD & CUSTOMIZATION
// =========================================================

function normalizeCSVHeader(header) {
    return String(header || "")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
}

function isBlankRow(row) {
    return Object.values(row).every(value =>
        String(value ?? "").trim() === ""
    );
}

function numericValue(value) {
    if (
        value === null ||
        value === undefined ||
        value === ""
    ) {
        return null;
    }

    const cleaned = String(value).replace(
        /[,₨$%\s]/g,
        ""
    );

    if (cleaned === "") return null;

    const parsed = Number(cleaned);

    return Number.isFinite(parsed) ? parsed : null;
}

function findHeader(headers, candidates) {
    return headers.find(header =>
        candidates.includes(header)
    );
}

function processUploadedCompanyCSV() {
    const file = $("companyCsvFile")?.files?.[0];

    const companyName =
        $("uploadedCompanyName")?.value.trim();

    if (!file) {
        setText(
            "companyCSVStatus",
            "Please select a CSV file first."
        );
        return;
    }

    if (!companyName) {
        setText(
            "companyCSVStatus",
            "Please enter the company name."
        );
        return;
    }

    if (!file.name.toLowerCase().endsWith(".csv")) {
        setText(
            "companyCSVStatus",
            "Only CSV files are supported."
        );
        return;
    }

    const reader = new FileReader();

    setText(
        "companyCSVStatus",
        "Reading and processing your company file..."
    );

    reader.onload = event => {
        try {
            const rawRecords = parseCSV(event.target.result);

            if (!rawRecords.length) {
                throw new Error(
                    "The CSV file is empty or has no usable records."
                );
            }

            const originalHeaders =
                Object.keys(rawRecords[0]);

            const normalizedHeaders =
                originalHeaders.map(normalizeCSVHeader);

            if (normalizedHeaders.some(header => !header)) {
                throw new Error(
                    "One or more column headings are empty or invalid."
                );
            }

            if (
                new Set(normalizedHeaders).size !==
                normalizedHeaders.length
            ) {
                throw new Error(
                    "Two or more columns become identical after header cleaning. Please rename the duplicate columns."
                );
            }

            customizedCSVHeaders = [
                ...normalizedHeaders,
                "company_name",
                "data_source",
                "record_status"
            ];

            customizedCompanyCSV = rawRecords
                .filter(row => !isBlankRow(row))
                .map(row => {
                    const cleanRow = {};

                    originalHeaders.forEach(
                        (originalHeader, index) => {
                            const cleanHeader =
                                normalizedHeaders[index];

                            let value = String(
                                row[originalHeader] ?? ""
                            ).trim();

                            const parsed = numericValue(value);

                            if (
                                parsed !== null &&
                                /^-?[\d,₨$%. ]+$/.test(value)
                            ) {
                                value = parsed;
                            }

                            cleanRow[cleanHeader] = value;
                        }
                    );

                    cleanRow.company_name = companyName;
                    cleanRow.data_source = "Company Uploaded CSV";
                    cleanRow.record_status = "Processed";

                    return cleanRow;
                });

            if (!customizedCompanyCSV.length) {
                throw new Error(
                    "No non-empty data rows were found."
                );
            }

            addFinancialCalculations();
            renderCompanyCSVPreview();
            renderCompanyCSVSummary();

            const downloadButton = $("downloadCompanyCSV");

            if (downloadButton) {
                downloadButton.disabled = false;
            }

            setText(
                "companyCSVStatus",
                `Success: ${customizedCompanyCSV.length} rows processed for ${companyName}. Original project datasets were not changed.`
            );

        } catch (error) {
            console.error(
                "Company CSV processing:",
                error
            );

            customizedCompanyCSV = [];
            customizedCSVHeaders = [];

            setText(
                "companyCSVStatus",
                `Processing error: ${error.message}`
            );

            setHTML("companyCSVHead", "");
            setHTML("companyCSVPreview", "");
            setHTML("companyCSVSummary", "");

            const downloadButton = $("downloadCompanyCSV");

            if (downloadButton) {
                downloadButton.disabled = true;
            }
        }
    };

    reader.onerror = () => {
        setText(
            "companyCSVStatus",
            "Unable to read the selected file."
        );
    };

    reader.readAsText(file);
}

function addFinancialCalculations() {
    if (!customizedCompanyCSV.length) return;

    const headers = Object.keys(
        customizedCompanyCSV[0]
    );

    const revenueColumn = findHeader(headers, [
        "revenue",
        "total_revenue",
        "revenue_pkr",
        "revenue_pkr_bn",
        "sales",
        "net_sales"
    ]);

    const profitColumn = findHeader(headers, [
        "net_profit",
        "profit",
        "net_income",
        "profit_after_tax",
        "pat",
        "net_profit_pkr",
        "net_profit_pkr_bn"
    ]);

    const assetsColumn = findHeader(headers, [
        "total_assets",
        "assets",
        "total_assets_pkr_bn"
    ]);

    const equityColumn = findHeader(headers, [
        "total_equity",
        "equity",
        "shareholders_equity"
    ]);

    customizedCompanyCSV.forEach(row => {
        if (revenueColumn && profitColumn) {
            const revenue = numericValue(
                row[revenueColumn]
            );

            const profit = numericValue(
                row[profitColumn]
            );

            row.calculated_net_profit_margin_pct =
                revenue !== null &&
                profit !== null &&
                revenue !== 0
                    ? Number(
                        ((profit / revenue) * 100).toFixed(2)
                    )
                    : "";
        }

        if (profitColumn && assetsColumn) {
            const profit = numericValue(
                row[profitColumn]
            );

            const assets = numericValue(
                row[assetsColumn]
            );

            row.calculated_return_on_assets_pct =
                profit !== null &&
                assets !== null &&
                assets !== 0
                    ? Number(
                        ((profit / assets) * 100).toFixed(2)
                    )
                    : "";
        }

        if (profitColumn && equityColumn) {
            const profit = numericValue(
                row[profitColumn]
            );

            const equity = numericValue(
                row[equityColumn]
            );

            row.calculated_return_on_equity_pct =
                profit !== null &&
                equity !== null &&
                equity !== 0
                    ? Number(
                        ((profit / equity) * 100).toFixed(2)
                    )
                    : "";
        }
    });

    customizedCSVHeaders = unique(
        customizedCompanyCSV.flatMap(row =>
            Object.keys(row)
        )
    );
}

function renderCompanyCSVPreview() {
    if (!customizedCompanyCSV.length) return;

    const headers = customizedCSVHeaders;

    setHTML("companyCSVHead", `
        <tr>
            ${headers.map(header => `
                <th>${escapeHTML(header)}</th>
            `).join("")}
        </tr>
    `);

    setHTML(
        "companyCSVPreview",
        customizedCompanyCSV
            .slice(0, 20)
            .map(row => `
                <tr>
                    ${headers.map(header => `
                        <td>
                            ${escapeHTML(row[header] ?? "")}
                        </td>
                    `).join("")}
                </tr>
            `).join("")
    );
}

function renderCompanyCSVSummary() {
    const rowCount = customizedCompanyCSV.length;
    const columnCount = customizedCSVHeaders.length;

    const numericColumns = customizedCSVHeaders.filter(
        header =>
            customizedCompanyCSV.some(row =>
                row[header] !== "" &&
                row[header] !== null &&
                typeof row[header] === "number"
            )
    ).length;

    setHTML("companyCSVSummary", `
        <div class="kpi-card">
            <span>Processed Records</span>
            <strong>${formatNumber(rowCount, 0)}</strong>
        </div>

        <div class="kpi-card">
            <span>Standardized Columns</span>
            <strong>${formatNumber(columnCount, 0)}</strong>
        </div>

        <div class="kpi-card">
            <span>Numeric Columns</span>
            <strong>${formatNumber(numericColumns, 0)}</strong>
        </div>

        <div class="kpi-card">
            <span>Processing Status</span>
            <strong>Ready</strong>
        </div>
    `);
}

function downloadCustomizedCompanyCSV() {
    if (!customizedCompanyCSV.length) return;

    const headers = customizedCSVHeaders;

    const escapeCSV = value => {
        const text = String(value ?? "");

        return `"${text.replace(/"/g, '""')}"`;
    };

    const lines = [
        headers.map(escapeCSV).join(","),

        ...customizedCompanyCSV.map(row =>
            headers.map(header =>
                escapeCSV(row[header])
            ).join(",")
        )
    ];

    const csvContent =
        "\uFEFF" + lines.join("\r\n");

    const blob = new Blob(
        [csvContent],
        {
            type: "text/csv;charset=utf-8;"
        }
    );

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    const companyName =
        $("uploadedCompanyName")?.value.trim() ||
        "Company";

    const safeName = companyName
        .replace(/[^a-z0-9-_]+/gi, "_")
        .replace(/^_+|_+$/g, "");

    link.href = url;

    link.download =
        `${safeName}_AgriIntel_Customized.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => {
        URL.revokeObjectURL(url);
    }, 1000);
}

function initCompanyCSVUpload() {
    $("processCompanyCSV")?.addEventListener(
        "click",
        processUploadedCompanyCSV
    );

    $("downloadCompanyCSV")?.addEventListener(
        "click",
        downloadCustomizedCompanyCSV
    );

    $("companyCsvFile")?.addEventListener(
        "change",
        () => {
            customizedCompanyCSV = [];
            customizedCSVHeaders = [];

            const button = $("downloadCompanyCSV");

            if (button) {
                button.disabled = true;
            }

            setHTML("companyCSVHead", "");
            setHTML("companyCSVPreview", "");
            setHTML("companyCSVSummary", "");

            const file = $("companyCsvFile").files[0];

            if (file) {
                setText(
                    "companyCSVStatus",
                    `Selected file: ${file.name}`
                );
            }
        }
    );
}

// =========================================================
// 19. RENDER ALL MODULES
// =========================================================

function renderAllModules() {
    populateScenarioDropdowns();

    renderOverview();
    renderCompanyExplorer();
    renderFinancialAnalytics();
    renderComparison();
    renderTransport();
    renderWeather();
    renderRisk();
    renderDataExplorer();
}

// =========================================================
// 20. WINDOW RESIZE
// =========================================================

let resizeTimeout = null;

window.addEventListener("resize", () => {
    clearTimeout(resizeTimeout);

    resizeTimeout = setTimeout(() => {
        if (typeof Plotly !== "undefined") {
            document.querySelectorAll(".js-plotly-plot")
                .forEach(chart => {
                    try {
                        Plotly.Plots.resize(chart);
                    } catch (error) {
                        console.warn(
                            "Chart resize skipped.",
                            error
                        );
                    }
                });
        }

        if (routeMap) {
            routeMap.invalidateSize();
        }
    }, 250);
});

// =========================================================
// 21. START APPLICATION
// =========================================================

document.addEventListener("DOMContentLoaded", async () => {
    console.log("AgriIntel AI starting...");

    initTheme();
    initNavigation();
    initPrediction();
    initScenarioSimulator();
    initDataManagement();
    initCompanyCSVUpload();

    try {
        await loadAllData();
        await loadModelMetrics();

        console.log("AgriIntel AI ready.");

    } catch (error) {
        console.error(
            "Application initialization error:",
            error
        );

        setText(
            "dataStatus",
            "Application initialized with some data loading errors."
        );
    }
});
