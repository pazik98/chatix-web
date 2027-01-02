/**
 * Instance administration page: users and registration invite codes
 */
import {
  Accessor,
  For,
  Match,
  Show,
  Switch,
  createEffect,
  createMemo,
  createSignal,
} from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/solid-query";
import { css } from "styled-system/css";

import { AccountInvites } from "@revolt/app";
import { useClient } from "@revolt/client";
import { useInstance } from "@revolt/instance";
import { useModals } from "@revolt/modal";
import {
  Avatar,
  Button,
  CircularProgress,
  Column,
  DataTable,
  Dialog,
  Row,
  Searchbar,
  Symbol,
  TabGroup,
  Text,
  TextField,
} from "@revolt/ui";

/**
 * User entry as returned by the API
 */
export interface AdminUserData {
  _id: string;
  username: string;
  discriminator: string;
  avatar?: { _id: string; tag: string } | null;
  bot: boolean;
  system: boolean;
  created_at: string;
  email?: string | null;
  invite_code?: string | null;
  banned: boolean;
  ban_reason?: string | null;
}

/**
 * Resolve the avatar URL of a user, falling back to the generated default
 */
export function useAvatarURL() {
  const client = useClient();
  const instance = useInstance();

  return (user: Pick<AdminUserData, "_id" | "avatar">) =>
    user.avatar
      ? `${instance.mediaUrl}/${user.avatar.tag}/${user.avatar._id}`
      : `${client().options.baseURL}/users/${user._id}/default_avatar`;
}

/**
 * User list filters
 */
type UserFilter = "all" | "banned" | "bots" | "humans";

const FILTERS: UserFilter[] = ["all", "banned", "bots", "humans"];

/**
 * Render the label of a user filter
 */
function filterTitle(id: UserFilter) {
  switch (id) {
    case "all":
      return <Trans>All</Trans>;
    case "banned":
      return <Trans>Banned</Trans>;
    case "bots":
      return <Trans>Bots</Trans>;
    case "humans":
      return <Trans>Users</Trans>;
  }
}

/**
 * Key for the persisted manual width of the admin shell
 */
const WIDTH_KEY = "chatix:admin-width";

/**
 * Minimum width of the admin shell in pixels
 */
const MIN_WIDTH = 560;

/**
 * Administration page with user and invite code management
 */
export function AdminPage() {
  const { t } = useLingui();
  const [page, setPage] = createSignal<"users" | "invites">("users");
  const [codeFilter, setCodeFilter] = createSignal<string | undefined>();
  const [width, setWidth] = createSignal<number | undefined>(
    Number(localStorage.getItem(WIDTH_KEY)) || undefined,
  );

  /**
   * Drag the right edge of the shell to resize it manually
   */
  function startResize(event: PointerEvent) {
    event.preventDefault();

    const shell = (event.currentTarget as HTMLElement).parentElement!;
    const left = shell.getBoundingClientRect().left;

    const move = (pointer: PointerEvent) => {
      setWidth(Math.max(MIN_WIDTH, pointer.clientX - left));
    };

    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);

      const current = width();
      if (current) localStorage.setItem(WIDTH_KEY, String(current));
    };

    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  /**
   * Switch to the user list filtered by an invite code
   */
  function showUsersForCode(code: string) {
    setCodeFilter(code);
    setPage("users");
  }

  return (
    <div
      class={shell}
      style={{ width: width() ? `${width()}px` : "100%" }}
      onDblClick={() => {
        setWidth(undefined);
        localStorage.removeItem(WIDTH_KEY);
      }}
    >
      <div use:scrollable={{ direction: "y" }} class={shellInner}>
        <Column>
          <TabGroup
            pages={{
              users: {
                title: t`Users`,
                icon: <Symbol>group</Symbol>,
                children: () => <AdminUsers filterCode={codeFilter} />,
              },
              invites: {
                title: t`Invite Codes`,
                icon: <Symbol>confirmation_number</Symbol>,
                children: () => (
                  <AccountInvites onShowUsers={showUsersForCode} />
                ),
              },
            }}
            currentPage={page}
            onChange={(id) => setPage(id as "users" | "invites")}
          />
        </Column>
      </div>
      <div
        class={resizeHandle}
        use:floating={{
          tooltip: {
            placement: "right",
            content: t`Drag to resize`,
          },
        }}
        onPointerDown={startResize}
      />
    </div>
  );
}

/**
 * Searchable, filterable list of all instance users
 */
function AdminUsers(props: { filterCode?: Accessor<string | undefined> }) {
  const { t } = useLingui();
  const client = useClient();
  const { showError } = useModals();
  const queryClient = useQueryClient();
  const avatarURL = useAvatarURL();

  const [search, setSearch] = createSignal("");
  const [filter, setFilter] = createSignal<UserFilter>("all");
  const [banTarget, setBanTarget] = createSignal<AdminUserData | undefined>();
  const [banReason, setBanReason] = createSignal("");

  // Adopt an invite code filter pushed from the invite list
  createEffect(() => {
    const code = props.filterCode?.();
    if (code) setSearch(code);
  });

  const query = useQuery(() => ({
    queryKey: ["adminUsers"],
    queryFn: () =>
      client().api.get("/users" as never) as Promise<AdminUserData[]>,
  }));

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["adminUsers"] });

  const ban = useMutation(() => ({
    mutationFn: (target: AdminUserData) =>
      client().api.put(`/users/${target._id}/ban` as never, {
        reason: banReason() || null,
      }) as Promise<unknown>,
    onSuccess: invalidate,
    onError: showError,
  }));

  const unban = useMutation(() => ({
    mutationFn: (target: AdminUserData) =>
      client().api.delete(
        `/users/${target._id}/ban` as never,
      ) as Promise<unknown>,
    onSuccess: invalidate,
    onError: showError,
  }));

  const filtered = createMemo(() => {
    const users = query.data ?? [];
    const needle = search().trim().toLowerCase();
    const current = filter();

    return users.filter((user) => {
      if (current === "banned" && !user.banned) return false;
      if (current === "bots" && !user.bot) return false;
      if (current === "humans" && user.bot) return false;

      if (!needle) return true;
      return (
        user.username.toLowerCase().includes(needle) ||
        user.discriminator.includes(needle) ||
        (user.email ?? "").toLowerCase().includes(needle) ||
        (user.invite_code ?? "").toLowerCase().includes(needle)
      );
    });
  });

  function openBanDialog(user: AdminUserData) {
    setBanReason(user.ban_reason ?? "");
    setBanTarget(user);
  }

  return (
    <Column>
      <Row align gap="sm" class={toolbar}>
        <div class={searchWrap}>
          <Searchbar
            value={search()}
            onInput={setSearch}
            placeholder={t`Search users`}
            leadingIcon={<Symbol>search</Symbol>}
          />
        </div>
        <Row gap="xs">
          <For each={FILTERS}>
            {(entry) => (
              <Button
                group="standard"
                variant={filter() === entry ? "tonal" : "text"}
                onPress={() => setFilter(entry)}
              >
                {filterTitle(entry)}
              </Button>
            )}
          </For>
        </Row>
      </Row>
      <DataTable
        columns={[
          <Trans>User</Trans>,
          <Trans>Email</Trans>,
          <Trans>Registered</Trans>,
          <Trans>Invite Code</Trans>,
          <Trans>Status</Trans>,
        ]}
        itemCount={filtered().length}
      >
        {(page, itemsPerPage) => (
          <Switch>
            <Match when={query.isLoading}>
              <DataTable.Row>
                <DataTable.Cell colspan={5}>
                  <CircularProgress />
                </DataTable.Cell>
              </DataTable.Row>
            </Match>
            <Match when={query.data}>
              <For
                each={filtered().slice(
                  page * itemsPerPage,
                  page * itemsPerPage + itemsPerPage,
                )}
              >
                {(user) => (
                  <DataTable.Row>
                    <DataTable.Cell>
                      <Row align gap="xs">
                        <a
                          class={userLink}
                          href={`/users/${user._id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                        >
                          <Avatar size={28} src={avatarURL(user)} />
                          <Text>
                            {user.username}
                            <Show when={user.discriminator !== "0000"}>
                              #{user.discriminator}
                            </Show>
                          </Text>
                        </a>
                        <Show when={user.bot}>
                          <Text class="label">
                            <Trans>Bot</Trans>
                          </Text>
                        </Show>
                        <Show when={user.system}>
                          <Text class="label">
                            <Trans>System</Trans>
                          </Text>
                        </Show>
                      </Row>
                    </DataTable.Cell>
                    <DataTable.Cell>
                      <Show when={user.email} fallback={<Text>—</Text>}>
                        {(email) => <Text>{email()}</Text>}
                      </Show>
                    </DataTable.Cell>
                    <DataTable.Cell>
                      <Text>{new Date(user.created_at).toLocaleString()}</Text>
                    </DataTable.Cell>
                    <DataTable.Cell>
                      <Show when={user.invite_code} fallback={<Text>—</Text>}>
                        {(code) => <Text class="label">{code()}</Text>}
                      </Show>
                    </DataTable.Cell>
                    <DataTable.Cell>
                      <Row align gap="xs">
                        <Show
                          when={user.banned}
                          fallback={
                            <Text>
                              <Trans>Active</Trans>
                            </Text>
                          }
                        >
                          <span
                            use:floating={{
                              tooltip: {
                                placement: "bottom",
                                content:
                                  user.ban_reason ??
                                  t`Banned from this instance`,
                              },
                            }}
                          >
                            <Text>
                              <Trans>Banned</Trans>
                            </Text>
                          </span>
                        </Show>
                        <Show
                          when={user.banned}
                          fallback={
                            <Button
                              size="icon"
                              variant="text"
                              use:floating={{
                                tooltip: {
                                  placement: "bottom",
                                  content: t`Ban user`,
                                },
                              }}
                              onPress={() => openBanDialog(user)}
                            >
                              <Symbol size={20}>block</Symbol>
                            </Button>
                          }
                        >
                          <Button
                            size="icon"
                            variant="text"
                            use:floating={{
                              tooltip: {
                                placement: "bottom",
                                content: t`Unban user`,
                              },
                            }}
                            onPress={() => unban.mutate(user)}
                          >
                            <Symbol size={20}>check</Symbol>
                          </Button>
                        </Show>
                      </Row>
                    </DataTable.Cell>
                  </DataTable.Row>
                )}
              </For>
            </Match>
          </Switch>
        )}
      </DataTable>
      <Dialog
        show={!!banTarget()}
        onClose={() => setBanTarget(undefined)}
        icon={<Symbol>block</Symbol>}
        title={<Trans>Ban user</Trans>}
        actions={[
          { text: <Trans>Cancel</Trans> },
          {
            text: <Trans>Ban</Trans>,
            onClick: async () => {
              const target = banTarget();
              if (target) {
                await ban.mutateAsync(target);
                setBanTarget(undefined);
              }
            },
          },
        ]}
      >
        <Column>
          <Text>{t`Ban ${banTarget()?.username} from this instance.`}</Text>
          <TextField
            label={t`Reason`}
            value={banReason()}
            onInput={(event) => setBanReason(event.currentTarget.value)}
          />
        </Column>
      </Dialog>
    </Column>
  );
}

const shell = css({
  position: "relative",
  maxWidth: "100%",
});

const shellInner = css({
  height: "100%",
});

const resizeHandle = css({
  position: "absolute",
  top: 0,
  bottom: 0,
  right: "-6px",
  width: "12px",
  cursor: "col-resize",
  zIndex: 1,
});

const userLink = css({
  display: "inline-flex",
  alignItems: "center",
  gap: "var(--gap-xs)",
  color: "inherit",
  textDecoration: "none",

  "&:hover": {
    textDecoration: "underline",
  },
});

const toolbar = css({
  flexWrap: "wrap",
});

const searchWrap = css({
  flex: "1",
  minWidth: "200px",
});
