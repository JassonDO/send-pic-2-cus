// ─── Table: Quản lý hàng ──────────────────────────────────────────────────────
let rowCount = 0;

function addRow() {
  rowCount++;
  const tbody = document.getElementById("filmTableBody");
  const tr = document.createElement("tr");
  tr.dataset.id = rowCount;
  tr.innerHTML = `
    <td>${rowCount}</td>
    <td><input type="text" placeholder="VD: FILM-001" /></td>
    <td><input type="number" placeholder="36" min="0" /></td>
    <td><input type="text" placeholder="Ghi chú lỗi..." /></td>
    <td>
      <button type="button" class="btn-delete-row" onclick="deleteRow(this)">🗑</button>
    </td>
  `;
  tbody.appendChild(tr);
  updateSTT();
}

function deleteRow(btn) {
  btn.closest("tr").remove();
  updateSTT();
}

function updateSTT() {
  const rows = document.querySelectorAll("#filmTableBody tr");
  rows.forEach((row, idx) => {
    row.querySelector("td:first-child").textContent = idx + 1;
  });
}

function getTableRows() {
  const rows = document.querySelectorAll("#filmTableBody tr");
  return Array.from(rows).map((row) => {
    const inputs = row.querySelectorAll("input");
    return {
      filmCode: inputs[0].value.trim(),
      photoCount: inputs[1].value.trim(),
      note: inputs[2].value.trim(),
    };
  });
}

// Thêm 1 hàng mặc định lúc load
document.getElementById("addRowBtn").addEventListener("click", addRow);
addRow();

// ─── Google Drive Search ───────────────────────────────────────────────────────
let selectedDriveFile = null;

document.getElementById("driveSearchBtn").addEventListener("click", searchDrive);
document.getElementById("driveSearch").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    searchDrive();
  }
});

async function searchDrive() {
  const q = document.getElementById("driveSearch").value.trim();
  if (!q) return showToast("Vui lòng nhập từ khóa tìm kiếm!", "error");

  const resultsDiv = document.getElementById("driveResults");
  resultsDiv.innerHTML = `<div class="drive-result-item">⏳ Đang tìm kiếm...</div>`;
  resultsDiv.classList.remove("hidden");

  try {
    const res = await fetch(`/api/drive/search?q=${encodeURIComponent(q)}`);
    const data = await res.json();

    if (!res.ok) throw new Error(data.error);

    if (!data.files || data.files.length === 0) {
      resultsDiv.innerHTML = `<div class="drive-result-item">❌ Không tìm thấy file nào.</div>`;
      return;
    }

    resultsDiv.innerHTML = data.files
      .map(
        (file) => `
        <div class="drive-result-item" onclick="selectDriveFile('${file.id}', '${escapeAttr(file.name)}', '${file.webViewLink}', '${file.iconLink || ""}')">
          ${file.iconLink ? `<img src="${file.iconLink}" alt="" />` : "📄"}
          <span>${file.name}</span>
        </div>`
      )
      .join("");
  } catch (err) {
    resultsDiv.innerHTML = `<div class="drive-result-item">❌ Lỗi: ${err.message}</div>`;
  }
}

function escapeAttr(str) {
  return str.replace(/'/g, "\\'").replace(/"/g, "&quot;");
}

function selectDriveFile(id, name, link, icon) {
  selectedDriveFile = { id, name, link };

  document.getElementById("driveLink").href = link;
  document.getElementById("driveName").textContent = name;
  document.getElementById("selectedDrive").classList.remove("hidden");
  document.getElementById("driveResults").classList.add("hidden");
  document.getElementById("driveSearch").value = "";
}

document.getElementById("clearDrive").addEventListener("click", () => {
  selectedDriveFile = null;
  document.getElementById("selectedDrive").classList.add("hidden");
  document.getElementById("driveLink").href = "#";
  document.getElementById("driveName").textContent = "--";
});

// ─── Gửi Mail ─────────────────────────────────────────────────────────────────
document.getElementById("mailForm").addEventListener("submit", async (e) => {
  e.preventDefault();

  const toEmail = document.getElementById("toEmail").value.trim();
  const invoiceCode = document.getElementById("invoiceCode").value.trim();
  const tableRows = getTableRows();

  const validRows = tableRows.filter((r) => r.filmCode || r.photoCount);
  if (validRows.length === 0) {
    return showToast("Vui lòng thêm ít nhất 1 dòng thông tin film!", "error");
  }

  const submitBtn = document.getElementById("submitBtn");
  submitBtn.disabled = true;
  submitBtn.textContent = "⏳ Đang gửi...";

  try {
    const res = await fetch("/api/send-mail", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        toEmail,
        invoiceCode,
        tableRows: validRows,
        driveLink: selectedDriveFile?.link || null,
        driveName: selectedDriveFile?.name || null,
      }),
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    showToast("✅ " + data.message, "success");
    // Reset form
    document.getElementById("mailForm").reset();
    document.getElementById("filmTableBody").innerHTML = "";
    rowCount = 0;
    addRow();
    selectedDriveFile = null;
    document.getElementById("selectedDrive").classList.add("hidden");
  } catch (err) {
    showToast("❌ " + err.message, "error");
  } finally {
    submitBtn.disabled = false;
    submitBtn.textContent = "✉️ Gửi Mail";
  }
});

// ─── Toast ────────────────────────────────────────────────────────────────────
function showToast(msg, type = "success") {
  const toast = document.getElementById("toast");
  toast.textContent = msg;
  toast.className = `toast ${type}`;
  setTimeout(() => {
    toast.className = "toast hidden";
  }, 4000);
}