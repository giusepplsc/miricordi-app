import { createFileRoute } from "@tanstack/react-router";
import { CategoryScreen } from "@/components/category-screen";

export const Route = createFileRoute("/bambini")({
  component: () => <CategoryScreen categoryKey="bambini" />,
});
