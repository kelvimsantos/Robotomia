import mongoose from "mongoose";

const BodyModelSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: "active" },
    name: { type: String, default: "modelo" },
    format: { type: String, enum: ["stl", "glb", "gltf"], required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true },
    animation: { type: String, default: "normal" },
    animations: { type: [String], default: [] },
    updatedAt: { type: Date, default: Date.now }
  },
  { versionKey: false }
);

export default mongoose.model("BodyModel", BodyModelSchema);
