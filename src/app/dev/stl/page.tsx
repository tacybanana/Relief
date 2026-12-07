import { notFound } from "next/navigation";
import DevStlTestPage from "./DevStlTestPage";

export default function DevStlPage() {
  if (process.env.NODE_ENV === "production") {
    notFound();
  }

  return <DevStlTestPage />;
}
