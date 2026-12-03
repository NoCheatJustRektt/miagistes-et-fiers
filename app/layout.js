import './globals.css';

export const metadata = {
  title: "Musée des réussites de l'Humanité (2006-2046)",
  description:
    "Souvenirs du futur : un musée en 3D des inventions, découvertes et aventures humaines entre 2006 et 2046.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
