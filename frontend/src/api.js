export async function getPreset(whichOne) {
  const res = await fetch(`/api/etf/preset/${whichOne}`);
  if (!res.ok) {
    const msg = await res.text();
    throw new Error(msg || `Request failed (${res.status})`);
  }
  return res.json();
}

export async function sendWeightsFile(file) {
  const form = new FormData();
  form.append("file", file);

  const res = await fetch("/api/etf/analyze", {
    method: "POST",
    body: form
  });

  if (!res.ok) {
    const msg = await res.text();
    throw new Error(msg || `Request failed (${res.status})`);
  }
  return res.json();
}