import "@fontsource-variable/dm-sans";
import "@fontsource-variable/fraunces/wght-italic.css";
import "./style.css";
export const metadata = {
  title: "Twiggy Genie · Food, your way",
  description: "Find food that fits your taste, time and budget.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script
          dangerouslySetInnerHTML={{
            __html: `try{const t=localStorage.getItem("twiggy-theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch{}`,
          }}
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
