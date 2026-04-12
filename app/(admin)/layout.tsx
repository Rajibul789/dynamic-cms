import { AdminSessionProvider } from "@/components/admin/AdminSessionProvider";

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AdminSessionProvider>
      {/*
        Admin chrome (sidebar, topbar) is injected in Part 3.
        For Part 2, the layout only enforces session validity.
      */}
      <div className="min-h-screen bg-surface-100">{children}</div>
    </AdminSessionProvider>
  );
}
