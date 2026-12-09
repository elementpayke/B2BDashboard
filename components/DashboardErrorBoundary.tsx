"use client";

import React from "react";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";

type Props = { children: React.ReactNode };

type State = { error: Error | null };

/**
 * A render fault — often a response that arrived half-cut on a bad connection —
 * used to blank the whole dashboard. Keep the page up and offer a retry.
 */
export default class DashboardErrorBoundary extends React.Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <EmptyState
          tone="error"
          title="Something went wrong"
          description="The page hit a problem, often when the connection drops mid-load. Try again."
          action={
            <Button type="button" onClick={() => this.setState({ error: null })}>
              Try again
            </Button>
          }
        />
      );
    }
    return this.props.children;
  }
}
