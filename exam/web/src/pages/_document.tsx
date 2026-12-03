import { Head, Html, Main, NextScript } from 'next/document';

export default function Document() {
  return (
    <Html lang="en">
      <Head />
      <body className="bg-paper font-sans text-ink antialiased">
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
