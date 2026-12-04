import './globals.css';

export const metadata = {
  title: "Musée des réussites de l'Humanité (2006-2046)",
  description:
    "Souvenirs du futur : un musée futuriste en 3D des œuvres d'art créées entre 2006 et 2046 : peinture, musique, cinéma, jeu vidéo, architecture….",
};

export default function RootLayout({ children }) {
  return (
    <html lang="fr">
      <body>{children}</body>
    </html>
  );
}
