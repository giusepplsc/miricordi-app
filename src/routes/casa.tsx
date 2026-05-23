import { createFileRoute } from "@tanstack/react-router";
import { CategoryScreen } from "@/components/category-screen";

export const Route = createFileRoute("/casa")({
  component: () => <CategoryScreen categoryKey="casa" />,
});
