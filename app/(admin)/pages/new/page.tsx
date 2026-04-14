import { PageForm } from "@/components/admin/PageForm";

export default function NewPagePage() {
  return (
    <div className="p-6 max-w-6xl mx-auto">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-surface-900">New Page</h1>
        <p className="text-sm text-surface-500 mt-0.5">Create a new page for your public site.</p>
      </div>
      <PageForm mode="create" />
    </div>
  );
}
