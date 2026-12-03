export default function SiteFooter() {
  return (
    <footer className="pt-4 border-t border-gray-200 text-center text-sm text-gray-500">
      Made with ☕ by{" "}
      <a href="https://github.com/nibuno" target="_blank" rel="noopener noreferrer" className="text-gray-600 hover:text-gray-900">@nibuno</a>
      {" | "}
      <a href="https://github.com/nibuno/emoemo" target="_blank" rel="noopener noreferrer" className="text-gray-600 hover:text-gray-900">GitHub</a>
      {" | "}
      <a href="./privacy.html" className="text-gray-600 hover:text-gray-900">プライバシー</a>
    </footer>
  );
}
