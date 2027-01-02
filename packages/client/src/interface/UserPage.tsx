/**
 * Account page for a single user
 */
import { Match, Show, Switch } from "solid-js";

import { useParams } from "@solidjs/router";

import { Trans, useLingui } from "@lingui/solid/macro";
import { useQuery } from "@tanstack/solid-query";
import { css } from "styled-system/css";

import { useClient } from "@revolt/client";
import { Avatar, CircularProgress, Column, Row, Text } from "@revolt/ui";
import { AdminUserData, useAvatarURL } from "./Admin";

/**
 * Read-only account page opened from the administration user list
 */
export function UserPage() {
  const { t } = useLingui();
  const params = useParams();
  const client = useClient();
  const avatarURL = useAvatarURL();

  const query = useQuery(() => ({
    queryKey: ["adminUsers"],
    queryFn: () =>
      client().api.get("/users" as never) as Promise<AdminUserData[]>,
  }));

  const user = () => query.data?.find((entry) => entry._id === params.id);

  return (
    <div use:scrollable={{ direction: "y" }} style={{ "max-width": "720px" }}>
      <Switch>
        <Match when={query.isLoading}>
          <CircularProgress />
        </Match>
        <Match when={user()}>
          {(found) => (
            <Column gap="md" class={card}>
              <Row align gap="md">
                <Avatar size={96} src={avatarURL(found())} />
                <Column>
                  <Text class="title">
                    {found().username}
                    <Show when={found().discriminator !== "0000"}>
                      #{found().discriminator}
                    </Show>
                  </Text>
                  <Row gap="xs">
                    <Show when={found().bot}>
                      <Text class="label">
                        <Trans>Bot</Trans>
                      </Text>
                    </Show>
                    <Show when={found().system}>
                      <Text class="label">
                        <Trans>System</Trans>
                      </Text>
                    </Show>
                    <Show
                      when={found().banned}
                      fallback={<Trans>Active</Trans>}
                    >
                      <Text class="label">
                        <Trans>Banned</Trans>
                      </Text>
                    </Show>
                  </Row>
                </Column>
              </Row>
              <Column class={details}>
                <Row gap="sm">
                  <Text class="label">
                    <Trans>Email</Trans>
                  </Text>
                  <Text>{found().email ?? "—"}</Text>
                </Row>
                <Row gap="sm">
                  <Text class="label">
                    <Trans>Registered</Trans>
                  </Text>
                  <Text>{new Date(found().created_at).toLocaleString()}</Text>
                </Row>
                <Row gap="sm">
                  <Text class="label">
                    <Trans>Invite Code</Trans>
                  </Text>
                  <Text>{found().invite_code ?? "—"}</Text>
                </Row>
                <Show when={found().banned && found().ban_reason}>
                  <Row gap="sm">
                    <Text class="label">
                      <Trans>Ban Reason</Trans>
                    </Text>
                    <Text>{found().ban_reason}</Text>
                  </Row>
                </Show>
                <Row gap="sm">
                  <Text class="label">
                    <Trans>User Id</Trans>
                  </Text>
                  <Text>{found()._id}</Text>
                </Row>
              </Column>
              <a class={backLink} href="/admin">
                {t`Back to administration`}
              </a>
            </Column>
          )}
        </Match>
        <Match when={query.data && !user()}>
          <Text>
            <Trans>User not found</Trans>
          </Text>
        </Match>
      </Switch>
    </div>
  );
}

const card = css({
  padding: "var(--gap-lg)",
});

const details = css({
  gap: "var(--gap-xs)",
});

const backLink = css({
  color: "inherit",
});
