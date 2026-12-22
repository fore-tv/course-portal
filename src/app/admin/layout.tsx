import { redirect } from "next/navigation";
import Link from "next/link";
import { BarChart3, Building2, Video, Cloud, User } from "lucide-react";
import { getAdmin } from "@/lib/access";
import { cn } from "@/lib/utils";

const nav = [
  { href: "/admin/courses", label: "Courses", icon: Building2 },
  { href: "/admin/streams", label: "Streams", icon: Video },
  { href: "/admin/analytics", label: "Analytics", icon: BarChart3 },
  { href: "/admin/cloud", label: "Forebox Cloud", icon: Cloud },
];

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!(await getAdmin())) redirect("/dashboard");

  return (
    <div className="flex min-h-screen flex-col md:flex-row">
      <aside className="w-56 border-r border-border bg-muted/30 p-4">
        <Link
          href="/admin/courses"
          className="mb-4 block text-lg font-bold text-primary"
        >
          Fore.tv Admin
        </Link>
        <nav className="flex flex-col gap-1">
          {nav.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
          <Link
            href="/dashboard/account"
            className="mt-4 flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <User className="h-4 w-4" />
            Your account
          </Link>
        </nav>
      </aside>
      <main className="flex-1 p-6">{children}</main>
    </div>
  );
}
