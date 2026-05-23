import { createFileRoute } from "@tanstack/react-router";
import { CategoryScreen } from "@/components/category-screen";

export const Route = createFileRoute("/famiglia")({
  component: () => <CategoryScreen categoryKey="famiglia" />,
});
