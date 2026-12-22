import Link from "next/link";
import { redirect } from "next/navigation";
import { Activity, Layers, Video } from "lucide-react";
import { auth } from "@/auth";
import { Button } from "@/components/ui/button";

const features = [
  { icon: Video, title: "Watch your stream", body: "See exactly what your viewers see, live." },
  { icon: Activity, title: "Know it's on air", body: "Live, reconnecting or off for the night, at a glance." },
  { icon: Layers, title: "Add your graphics", body: "Put your logo and sponsors on the stream in seconds." },
];

export default async function HomePage() {
  const session = await auth();
  if (session?.user) redirect("/dashboard");

  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-border bg-card">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <Link href="https://www.fore.tv/" className="text-2xl font-bold text-primary">
            fore.tv
          </Link>
          <Link href="/login">
            <Button variant="ghost">Sign in</Button>
          </Link>
        </div>
      </header>

      <main className="flex-1">
        <section className="container mx-auto px-4 py-24 text-center md:py-32">
          <h1 className="text-4xl tracking-tight text-foreground md:text-5xl lg:text-6xl">
            Your course&apos;s live stream, in one place
          </h1>
          <p className="mx-auto mt-6 max-w-2xl text-lg text-muted-foreground">
            The Fore.tv portal for our partner courses.
          </p>
          <div className="mt-10">
            <Link href="/login">
              <Button size="lg" className="text-base">
                Sign in
              </Button>
            </Link>
          </div>
        </section>

        <section className="border-t border-border bg-muted/30 py-24">
          <div className="container mx-auto grid max-w-4xl gap-12 px-4 md:grid-cols-3">
            {features.map(({ icon: Icon, title, body }) => (
              <div key={title} className="flex flex-col items-center space-y-4 text-center">
                <div className="rounded-full bg-primary/10 p-4">
                  <Icon className="h-8 w-8 text-primary" />
                </div>
                <h3 className="text-lg font-semibold">{title}</h3>
                <p className="text-sm text-muted-foreground">{body}</p>
              </div>
            ))}
          </div>
        </section>
      </main>

      <footer className="border-t border-border py-8">
        <div className="container mx-auto px-4 text-center text-sm text-muted-foreground">
          © {new Date().getFullYear()} Fore.tv. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
