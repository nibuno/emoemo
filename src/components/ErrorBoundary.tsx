import { Component, type ReactNode } from "react";
import { captureException } from "../utils/errorReporter";

export default class ErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error: unknown) {
    captureException(error, "react.render");
  }

  render() {
    if (this.state.failed) {
      return <p role="alert">画面を表示できませんでした。ページを再読み込みしてください。</p>;
    }
    return this.props.children;
  }
}
