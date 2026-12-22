import './globals.css';

export const metadata = {
  title: 'FlowPilot',
  description: 'Website audit SaaS: scheduled audits, scored reports and AI suggestions.',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <div className="mx-auto max-w-5xl px-4 py-8">{children}</div>
      </body>
    </html>
  );
}
