import React, { useEffect, useMemo, useRef, useState } from "react";
import Plotly from "plotly.js-dist-min";
import { getPreset, sendWeightsFile } from "./api";
import "./styles.css";

function dollars(x) {
  if (Number.isFinite(x)) return `$${x.toFixed(4)}`;
  return "-";
}

function safeCsvCell(v) {
  if (v === null || v === undefined) return "";
  const s = String(v);
  // escape if needed
  if (s.includes(",") || s.includes('"') || s.includes("\n")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function downloadTableCsv(rows, filename) {
  const header = ["name", "weight", "latestClose"];
  const lines = [header.join(",")];

  for (const r of rows) {
    lines.push(
      [safeCsvCell(r.name), safeCsvCell(r.weight), safeCsvCell(r.latestClose)].join(",")
    );
  }

  const csvText = lines.join("\n");
  const blob = new Blob([csvText], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();

  URL.revokeObjectURL(url);
}

function PlotBox({ title, plotData, layoutExtra }) {
  const divRef = useRef(null);

  useEffect(() => {
    if (!divRef.current) return;

    const layout = {
      height: 420,
      margin: { l: 55, r: 20, t: 20, b: 45 },
      ...layoutExtra
    };

    const config = {
      responsive: true,
      displaylogo: false
    };

    Plotly.react(divRef.current, plotData, layout, config);

    return () => {
      if (divRef.current) Plotly.purge(divRef.current);
    };
  }, [plotData, layoutExtra]);

  return (
    <div className="card">
      <h3 style={{ marginTop: 0 }}>{title}</h3>
      <div ref={divRef} />
    </div>
  );
}

export default function App() {
  const [etfData, setEtfData] = useState(null);
  const [busy, setBusy] = useState("");
  const [err, setErr] = useState("");

  const [pickedFileName, setPickedFileName] = useState("");
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState("name");
  const [sortDir, setSortDir] = useState("asc");

  async function loadOne(whichOne) {
    try {
      setErr("");
      setBusy(`Loading ${whichOne}...`);
      setPickedFileName("");
      const data = await getPreset(whichOne);
      setEtfData(data);
    } catch (loadError) {
      setErr(loadError?.message || "Something went wrong");
    } finally {
      setBusy("");
    }
  }

  async function onPickFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;

    setPickedFileName(file.name);

    try {
      setErr("");
      setBusy(`Uploading ${file.name}...`);
      const data = await sendWeightsFile(file);
      setEtfData(data);
    } catch (uploadError) {
      setErr(uploadError?.message || "Upload failed");
    } finally {
      setBusy("");
      e.target.value = "";
    }
  }

  function flipSort(nextKey) {
    if (sortKey === nextKey) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortKey(nextKey);
      setSortDir("asc");
    }
  }

  const weightWarning = useMemo(() => {
    if (!etfData) return "";
    const diff = Math.abs(etfData.weightSum - 1);
    // small tolerance for float rounding
    if (diff <= 0.001) return "";
    return `Note: weights sum to ${etfData.weightSum.toFixed(4)}. Calculations use the weights as provided.`;
  }, [etfData]);

  const rows = useMemo(() => {
    if (!etfData) return [];

    const q = search.trim().toUpperCase();
    let list = etfData.rows;

    if (q) {
      list = list.filter(r => String(r.name).toUpperCase().includes(q));
    }

    const dir = sortDir === "asc" ? 1 : -1;
    return [...list].sort((a, b) => {
      const va = a[sortKey];
      const vb = b[sortKey];
      if (va < vb) return -1 * dir;
      if (va > vb) return 1 * dir;
      return 0;
    });
  }, [etfData, search, sortKey, sortDir]);

  const linePlot = useMemo(() => {
    if (!etfData) return [];
    return [
      {
        x: etfData.series.map(p => p.date),
        y: etfData.series.map(p => p.price),
        type: "scatter",
        mode: "lines",
        name: "ETF"
      }
    ];
  }, [etfData]);

  const barPlot = useMemo(() => {
    if (!etfData) return [];
    return [
      {
        x: etfData.top5.map(t => t.name),
        y: etfData.top5.map(t => t.value),
        type: "bar",
        name: "Holding value"
      }
    ];
  }, [etfData]);

  function onDownloadClick() {
    if (!etfData) return;
    const fileTag = pickedFileName ? pickedFileName.replace(/\.csv$/i, "") : "ETF";
    downloadTableCsv(etfData.rows, `${fileTag}_constituents.csv`);
  }

  return (
    <div className="page">
      <h1 style={{ marginBottom: 6 }}>ETF Price Viewer</h1>
      <small className="muted">
        Upload an ETF weights CSV with columns: <b>name</b>, <b>weight</b>
      </small>

      <div className="card">
        <div className="row">
          <button onClick={() => loadOne("ETF1")}>Load ETF1.csv</button>
          <button onClick={() => loadOne("ETF2")}>Load ETF2.csv</button>

          <label className="upload">
            Upload weights CSV
            <input
              type="file"
              accept=".csv"
              onChange={onPickFile}
              style={{ display: "none" }}
            />
          </label>

          <input
            className="search"
            placeholder="Search (ex: A)"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />

          <button onClick={onDownloadClick} disabled={!etfData}>
            Download table CSV
          </button>

          {busy ? <small className="muted">{busy}</small> : null}
        </div>

        {pickedFileName ? (
          <small className="muted" style={{ display: "block", marginTop: 6 }}>
            Selected file: <b>{pickedFileName}</b>
          </small>
        ) : null}

        {err ? <div className="err">{err}</div> : null}

        {etfData ? (
          <div style={{ marginTop: 10 }}>
            <div className="row">
              <div><b>Latest Date:</b> {etfData.latestDate}</div>
              <div><b>ETF Price:</b> {dollars(etfData.latestEtfPrice)}</div>
              <div><b>Weight Sum:</b> {etfData.weightSum.toFixed(4)}</div>
            </div>

            {weightWarning ? (
              <div className="warn" style={{ marginTop: 10 }}>
                {weightWarning}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {etfData ? (
        <>
          <div className="card">
            <h3 style={{ marginTop: 0 }}>Constituents</h3>
            <table>
              <thead>
                <tr>
                  <th onClick={() => flipSort("name")}>Name</th>
                  <th onClick={() => flipSort("weight")}>Weight</th>
                  <th onClick={() => flipSort("latestClose")}>Latest Close</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.name}>
                    <td>{r.name}</td>
                    <td>{r.weight}</td>
                    <td>{dollars(r.latestClose)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <PlotBox
            title="Reconstructed ETF Price (zoom/pan enabled)"
            plotData={linePlot}
            layoutExtra={{
              xaxis: { title: "Date" },
              yaxis: { title: "Price" }
            }}
          />

          <PlotBox
            title="Top 5 Holdings (weight * latest close)"
            plotData={barPlot}
            layoutExtra={{
              xaxis: { title: "Ticker" },
              yaxis: { title: "Value" }
            }}
          />
        </>
      ) : null}
    </div>
  );
}