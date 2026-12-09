import { Head, Html, Main, NextScript } from 'next/document';

export default function Document() {
  return (
    <Html lang="en">
      <Head>
        <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
        <meta name="theme-color" content="#0B4F4A" />
        <meta name="application-name" content="TiEEdu Exam" />
      </Head>
      <body className="bg-paper font-sans text-ink antialiased">
        <Main />
        <NextScript />
      </body>
    </Html>
  );
}
