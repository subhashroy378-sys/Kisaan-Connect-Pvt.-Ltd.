import React, { useState } from "react";

export function FarmApplication({ submit, busy, previous, editing = false }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit(Object.fromEntries(new FormData(e.currentTarget)));
      }}
    >
      <p>
        Customers will see your account name, farm name, area and crops once an
        admin approves your application.
      </p>
      {Object.entries({
        name: "Farm name",
        loc: "Public area (town and state)",
        crops: "Crops, separated by commas",
        address: "Farm address for admin review only",
      }).map(([key, label]) => (
        <label key={key}>
          {label}
          <input
            required
            name={key}
            maxLength={key === "address" ? 400 : 120}
            defaultValue={previous?.[key] || ""}
          />
        </label>
      ))}
      <button className="form-btn" disabled={busy}>
        {editing ? "Save changes" : "Submit for approval"}
      </button>
    </form>
  );
}

export function Applications({ sold, farms, action, busy }) {
  return (
    <>
      {["Pending", "Approved", "Suspended", "Rejected"].map((status) => {
        const group = farms.filter((f) => f.farm.status === status);
        return (
          <div key={status}>
            <h2>
              {status} · {group.length}
            </h2>
            {group.map(({ _id, name, email, farm }) => (
              <div className="kc-box farm-review" key={_id}>
                <b>
                  {farm.name} · {farm.loc}
                </b>
                <p>
                  {name} · {email}
                </p>
                <p>{farm.address}</p>
                <p>{farm.crops.join(", ")}</p>
                {status === "Approved" && (
                  <p>
                    Delivered sales · ₹
                    {sold
                      .flatMap((o) => o.items)
                      .filter((i) => i.seller === _id)
                      .reduce((n, i) => n + i.qty * i.price, 0)
                      .toLocaleString("en-IN")}
                  </p>
                )}
                <FarmControls id={_id} farm={farm} email={email} action={action} busy={busy} />
              </div>
            ))}
          </div>
        );
      })}
    </>
  );
}

export function PhotoField({ product, setUpload, setReading }) {
  const [url, setUrl] = useState(product.img || ""),
    [preview, show] = useState(""),
    [error, setError] = useState("");
  function pick(e) {
    const file = e.target.files[0];
    setUpload("");
    show("");
    setError("");
    if (!file) return;
    if (
      file.size > 5 * 1024 * 1024 ||
      !["image/jpeg", "image/png", "image/webp"].includes(file.type)
    ) {
      e.target.value = "";
      setError("Choose a JPEG, PNG or WebP image up to 5 MB.");
      return;
    }
    setReading(true);
    const reader = new FileReader();
    reader.onload = () => {
      setUpload(reader.result);
      show(reader.result);
    };
    reader.onerror = () => setError("Image could not be read");
    reader.onloadend = () => setReading(false);
    reader.readAsDataURL(file);
  }
  return (
    <div className="farm-photo">
      <label>
        Product photo · up to 5 MB
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          onChange={pick}
        />
      </label>
      {error && <p role="alert">{error}</p>}
      {!preview && (
        <label>
          Or image URL
          <input
            name="img"
            type="text"
            required
            pattern="https://.+|/api/photos/.+"
            placeholder="https://…"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
        </label>
      )}
      {(preview || url.startsWith("/api/photos/")) && (
        <img src={preview || url} alt="Product preview" />
      )}
    </div>
  );
}

const controls = {
  Pending: [["Approve", "Approved"], ["Reject", "Rejected"]],
  Approved: [["Suspend farmer", "Suspended"], ["Remove farmer role", "Removed"]],
  Suspended: [["Reactivate farmer", "Approved"], ["Remove farmer role", "Removed"]],
  Rejected: [],
};

function FarmControls({ id, farm, email, action, busy }) {
  const [editing, setEditing] = useState(false);
  const path = "farms/" + id;
  const current = farm.status;
  function change(status, label) {
    const warning = status === "Removed"
      ? "This archives the farm's listings and removes them from carts and wishlists. The login, admin permissions, store listings and order history stay intact. Selling again requires a new application."
      : status === "Suspended"
        ? "The farm and its listings will be hidden and removed from carts and wishlists until you reactivate the farm. Carts will not be restored."
        : "";
    if (warning && !window.confirm(label + " for " + email + "?\\n\\n" + warning)) return;
    action(path, { current, status });
  }
  if (editing) return (
    <div className="kc-editor" style={{display:"block"}}>
      <FarmApplication editing busy={busy} previous={farm}
        submit={details => action(path + "/edit", { ...details, current }, () => setEditing(false))} />
      <button disabled={busy} onClick={() => setEditing(false)}>Cancel</button>
    </div>
  );
  return (
    <div style={{display:"flex", flexWrap:"wrap", gap:8}}>
      <button disabled={busy} onClick={() => setEditing(true)}>Edit farmer details</button>
      {controls[current].map(([label,status]) => (
        <button key={status} disabled={busy}
          className={status === "Approved" ? "kc-primary" : "kc-delete"}
          onClick={() => change(status,label)}>{label}</button>
      ))}
    </div>
  );
}
