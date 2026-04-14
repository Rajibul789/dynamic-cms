import { AdminSessionProvider } from "@/components/admin/AdminSessionProvider";
import { AdminSidebar } from "@/components/admin/AdminSidebar";
import { ToastContainer } from "@/components/shared/Toast";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AdminSessionProvider>
      <div className="flex min-h-screen">
        <AdminSidebar />
        <main className="admin-main flex-1 overflow-y-auto">
          {children}
        </main>
      </div>
      <ToastContainer />
    </AdminSessionProvider>
  );
}
