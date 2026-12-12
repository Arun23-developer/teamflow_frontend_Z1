import type { Metadata } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'TeamFlow — Task Management Workspace',
  description: 'Role-based task tracking, status workflows, and due-date management backed by Spring Boot & PostgreSQL.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col">{children}</body>
    </html>
  );
}
