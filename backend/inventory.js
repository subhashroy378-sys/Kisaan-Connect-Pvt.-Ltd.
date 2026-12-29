import express from "express";
import {movement,schedule} from "./restock.js";
import sharp from "sharp";
import { Types } from "mongoose";
import { Router } from "express";
export function inventoryRoutes({ Product, User, check, field }) {
  const router = Router();
  router.use(express.json({ limit: "8mb" }));
  async function details(req, id, existing) {
    const body = req.body;
    const { stock } = body;
    check(
      Number.isSafeInteger(stock) && stock >= 0 && stock <= 1000000,
      "Enter a whole stock quantity from 0 to 1,000,000",
    );
    const { name, price, unit, category, img } = body;
    const farmer = req.seller
      ? req.user.farm.name
      : existing?.seller
        ? existing.farmer
        : body.farmer;
    const image = {};
    if (body.upload) {
      const match =
        typeof body.upload === "string" &&
        body.upload.match(
          /^data:image\/(?:jpeg|png|webp);base64,([a-zA-Z0-9+/=]+)$/,
        );
      check(match, "Choose a JPEG, PNG or WebP file");
      const bytes = Buffer.from(match[1], "base64");
      check(bytes.length <= 5 * 1024 * 1024, "Image exceeds 5 MB");
      try {
        const source = sharp(bytes, { limitInputPixels: 32000000 });
        const metadata = await source.metadata();
        if (!["jpeg", "png", "webp"].includes(metadata.format)) throw Error();
        image.photo = await source
          .rotate()
          .resize(1200, 1200, { fit: "inside", withoutEnlargement: true })
          .webp({ quality: 82 })
          .toBuffer();
      } catch {
        check(
          false,
          "Cannot read this photo. Try a smaller JPEG, PNG or WebP.",
        );
      }
      image.img = "/api/photos/" + id + "?v=" + Date.now();
    } else if (existing && img === existing.img) {
      image.img = existing.img;
    } else {
      check(
        /^https:\/\//.test(field(img, 1, 1000)),
        "Choose a photo or supply an HTTPS URL",
      );
      image.img = img.trim();
      image.photo = null;
    }
    check(
      Number.isSafeInteger(price) &&
        price > 0 &&
        price <= 100000 &&
        ["vegetables", "fruits", "dairy", "grains", "spices"].includes(
          category,
        ),
    );
    return {
      stock, restockDate:schedule(body,stock,check),
      name: field(name),
      description:field(body.description??existing?.description??'',0,1200),
      price,
      unit: field(unit),
      category,
      farmer: field(farmer),
      ...image,
    };
  }
  router.post("/", async (req, res) => {
    const _id = new Types.ObjectId();
    await Product.create({
      _id,
      seller: req.seller,
      ...(await details(req, _id)),
      id: Date.now(),
      badge: "Fresh",
    });
    res.sendStatus(201);
  });
  // Reject stale forms if another admin edited the listing or a sale changed stock.
  function current(req) {
    return {
      _id: req.params.id,
      ...(req.seller ? { seller: req.seller } : {}),
      archived: { $ne: true },
      updatedAt: new Date(field(req.body.updatedAt)),
    };
  }
  router.post("/:id", async (req, res) => {
    const existing = await Product.findOne(current(req));
    check(existing, "Listing unavailable or changed", 409);
    const product = await Product.findOneAndUpdate(current(req), {
      ...(existing.stock!==req.body.stock?movement("Set to",req.body.stock):{}),
      $set: await details(req, existing._id, existing),
    });
    check(product, "Listing changed. Refresh and try again.", 409);
    res.sendStatus(204);
  });
  router.post("/:id/delete", async (req, res) => {
    const product = await Product.findOneAndUpdate(current(req), {
      archived: true,
    });
    check(product, "Listing changed. Refresh and try again.", 409);
    await User.updateMany(
      {},
      { $pull: { cart: { sku: product.id }, wishlist: product.id } },
    );
    res.sendStatus(204);
  });
  return router;
}
