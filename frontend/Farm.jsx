import React, { useState } from "react";

export function FarmApplication({ submit, busy, previous }) {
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
        Submit for approval
      </button>
    </form>
  );
}

export function Applications({ sold, farms, action, busy }) {
  return (
    <>
      {["Pending", "Approved", "Rejected"].map((status) => {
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
                {status === "Pending" &&
                  ["Approved", "Rejected"].map((decision) => (
                    <button
                      key={decision}
                      className={
                        decision === "Approved" ? "kc-primary" : "kc-delete"
                      }
                      disabled={busy}
                      onClick={() =>
                        action("farms/" + _id, { status: decision })
                      }
                    >
                      {decision === "Approved" ? "Approve" : "Reject"}
                    </button>
                  ))}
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
