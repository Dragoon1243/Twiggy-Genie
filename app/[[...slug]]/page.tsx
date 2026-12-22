import { notFound } from "next/navigation";
import { Landing, Auth } from "@/components/welcome";
import Evaluation from "@/components/evaluation";
import Workspace from "@/components/workspace";
export default async function Page({
  params,
}: {
  params: Promise<{ slug?: string[] }>;
}) {
  const { slug = [] } = await params;
  const [page, id] = slug;
  if (page === "evaluation" && slug.length === 1) return <Evaluation />;
  if (!page) return <Landing />;
  if (page === "signup" || page === "login")
    return <Auth signup={page === "signup"} />;
  if (
    ![
      "chat",
      "restaurants",
      "menu",
      "orders",
      "profile",
      "connect",
      "join",
    ].includes(page)
  )
    notFound();
  return <Workspace key={slug.join("/")} page={page} id={id} />;
}
