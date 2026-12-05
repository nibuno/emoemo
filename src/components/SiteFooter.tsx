export default function SiteFooter() {
  return (
    <footer className="pt-4 border-t border-gray-200 dark:border-gray-800 text-center text-sm text-gray-500 dark:text-gray-400">
      Made with ☕ by{" "}
      <a href="https://github.com/nibuno" target="_blank" rel="noopener noreferrer" className="text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100">@nibuno</a>
      {" | "}
      <a href="https://github.com/nibuno/emoemo" target="_blank" rel="noopener noreferrer" className="text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100">GitHub</a>
      {" | "}
      <a href="./privacy.html" className="text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-gray-100">プライバシー</a>
    </footer>
  );
}
