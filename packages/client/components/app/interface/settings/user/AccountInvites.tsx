import { For, Match, Show, Switch, createMemo, createSignal } from "solid-js";

import { Trans, useLingui } from "@lingui/solid/macro";
import { useMutation, useQuery, useQueryClient } from "@tanstack/solid-query";
import { css } from "styled-system/css";

import { useClient } from "@revolt/client";
import { useInstance } from "@revolt/instance";
import { useModals } from "@revolt/modal";
import {
  Button,
  CircularProgress,
  Column,
  DataTable,
  Row,
  Symbol,
  Text,
  TextField,
} from "@revolt/ui";

/**
 * One registration made through an invite
 */
interface InviteUseData {
  user: string;
  username?: string | null;
  at: string;
}

/**
 * Account invite as returned by the API
 */
interface AccountInviteData {
  _id: string;
  used: boolean;
  revoked: boolean;
  claimed_by?: string;
  claimed_username?: string;
  uses: number;
  max_uses?: number | null;
  history: InviteUseData[];
}

/**
 * Invite list filters
 */
type InviteFilter = "all" | "active" | "revoked";

const INVITE_FILTERS: InviteFilter[] = ["all", "active", "revoked"];

/**
 * Render the label of an invite filter
 */
function inviteFilterTitle(id: InviteFilter) {
  switch (id) {
    case "all":
      return <Trans>All</Trans>;
    case "active":
      return <Trans>Active</Trans>;
    case "revoked":
      return <Trans>Revoked</Trans>;
  }
}

/**
 * Crockford base32 alphabet, the same one ULIDs use
 */
const CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

/**
 * Generate a random invite code in the ULID style
 */
function generateCode() {
  const bytes = new Uint8Array(26);
  crypto.getRandomValues(bytes);

  return Array.from(
    bytes,
    (byte) => CODE_ALPHABET[byte % CODE_ALPHABET.length],
  ).join("");
}

/**
 * Minimum length of a custom invite code
 */
const MIN_CODE_LENGTH = 5;

/**
 * List and issue account invite codes
 */
export function AccountInvites(props: {
  /**
   * Show the user list filtered by an invite code
   */
  onShowUsers?: (code: string) => void;
}) {
  const { t } = useLingui();
  const client = useClient();
  const instance = useInstance();
  const { showError } = useModals();
  const queryClient = useQueryClient();
  const [maxUses, setMaxUses] = createSignal("1");
  const [customCode, setCustomCode] = createSignal("");
  const [filter, setFilter] = createSignal<InviteFilter>("all");

  const query = useQuery(() => ({
    queryKey: ["accountInvites"],
    queryFn: () =>
      client().api.get("/account-invites" as never) as Promise<
        AccountInviteData[]
      >,
  }));

  const create = useMutation(() => ({
    mutationFn: () =>
      client().api.post("/account-invites" as never, {
        max_uses: issueLimit(),
        code: customCode().trim(),
      }) as Promise<AccountInviteData>,
    onSuccess() {
      setCustomCode("");
      queryClient.invalidateQueries({ queryKey: ["accountInvites"] });
    },
    onError: showError,
  }));

  /**
   * Build the use limit; 0 or empty means unlimited uses
   */
  function issueLimit() {
    const uses = Number(maxUses());
    return !maxUses() || uses <= 0 ? null : uses;
  }

  /**
   * Whether the custom code is long enough to be issued
   */
  const codeValid = createMemo(
    () => customCode().trim().length >= MIN_CODE_LENGTH,
  );

  const filtered = createMemo(() => {
    const invites = query.data ?? [];
    const current = filter();

    return invites.filter((invite) => {
      if (current === "active" && invite.revoked) return false;
      if (current === "revoked" && !invite.revoked) return false;
      return true;
    });
  });

  async function revokeInvite(invite: AccountInviteData) {
    try {
      await client().api.delete(`/account-invites/${invite._id}` as never);
      queryClient.invalidateQueries({ queryKey: ["accountInvites"] });
    } catch (error) {
      showError(error);
    }
  }

  function inviteLink(code: string) {
    return instance.href(`/login/create/${code}`);
  }

  /**
   * Usage counter shown in the status column; numbers only
   */
  function usage(invite: AccountInviteData) {
    return `${invite.uses}/${invite.max_uses ?? "∞"}`;
  }

  /**
   * Tooltip with the details behind the usage counter
   */
  function usageTooltip(invite: AccountInviteData) {
    if (invite.revoked) return t`Revoked`;
    if (invite.claimed_username) {
      return t`Last used by ${invite.claimed_username}`;
    }

    return t`${invite.uses} of ${invite.max_uses ?? "∞"} uses`;
  }

  return (
    <Column>
      <Row align gap="sm" class={issueRow}>
        <div class={usesField}>
          <TextField
            label={t`Uses`}
            type="number"
            min={0}
            value={maxUses()}
            onInput={(event) => setMaxUses(event.currentTarget.value)}
            helper={t`0 for unlimited`}
          />
        </div>
        <div class={codeFieldWrap}>
          <div class={codeField}>
            <TextField
              label={t`Custom code`}
              value={customCode()}
              onInput={(event) => setCustomCode(event.currentTarget.value)}
              helper={t`At least ${MIN_CODE_LENGTH} characters`}
            />
          </div>
          <Button
            size="icon"
            variant="text"
            use:floating={{
              tooltip: {
                placement: "bottom",
                content: t`Generate code`,
              },
            }}
            onPress={() => setCustomCode(generateCode())}
          >
            <Symbol size={20}>autorenew</Symbol>
          </Button>
        </div>
        <Button
          group="standard"
          onPress={() => create.mutate()}
          isDisabled={!codeValid() || create.isPending}
        >
          <Trans>Issue invite code</Trans>
        </Button>
      </Row>
      <Row gap="xs">
        <For each={INVITE_FILTERS}>
          {(entry) => (
            <Button
              group="standard"
              variant={filter() === entry ? "tonal" : "text"}
              onPress={() => setFilter(entry)}
            >
              {inviteFilterTitle(entry)}
            </Button>
          )}
        </For>
      </Row>
      <div class={tableWrap}>
        <DataTable
          columns={[<Trans>Invite Code</Trans>, <Trans>Status</Trans>, <></>]}
          itemCount={filtered().length}
        >
          {(page, itemsPerPage) => (
            <Switch>
              <Match when={query.isLoading}>
                <DataTable.Row>
                  <DataTable.Cell colspan={3}>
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
                  {(invite) => (
                    <DataTable.Row
                      class={invite.revoked ? revokedRow : undefined}
                    >
                      <DataTable.Cell class={codeCell}>
                        {invite._id}
                        <Button
                          size="icon"
                          variant="text"
                          use:floating={{
                            tooltip: {
                              placement: "bottom",
                              content: t`Copy invite code`,
                            },
                          }}
                          onPress={() =>
                            navigator.clipboard.writeText(invite._id)
                          }
                        >
                          <Symbol size={20}>content_copy</Symbol>
                        </Button>
                      </DataTable.Cell>
                      <DataTable.Cell>
                        <Row align gap="xs">
                          <span
                            class={usageWrap}
                            use:floating={{
                              tooltip: {
                                placement: "bottom",
                                content: usageTooltip(invite),
                              },
                            }}
                          >
                            <Text class="label">{usage(invite)}</Text>
                          </span>
                          <Show when={invite.revoked}>
                            <span
                              use:floating={{
                                tooltip: {
                                  placement: "bottom",
                                  content: t`Revoked`,
                                },
                              }}
                            >
                              <Symbol size={18} class={revokedIcon}>
                                cancel
                              </Symbol>
                            </span>
                          </Show>
                        </Row>
                      </DataTable.Cell>
                      <DataTable.Cell width="130px" class={actionsCell}>
                        <Show when={props.onShowUsers}>
                          <Button
                            size="icon"
                            variant="text"
                            use:floating={{
                              tooltip: {
                                placement: "bottom",
                                content: t`Show users registered with this code`,
                              },
                            }}
                            onPress={() => props.onShowUsers?.(invite._id)}
                          >
                            <Symbol size={20}>group</Symbol>
                          </Button>
                        </Show>
                        <Button
                          size="icon"
                          variant="text"
                          use:floating={{
                            tooltip: {
                              placement: "bottom",
                              content: t`Copy registration link`,
                            },
                          }}
                          onPress={() =>
                            navigator.clipboard.writeText(
                              inviteLink(invite._id),
                            )
                          }
                        >
                          <Symbol size={20}>link</Symbol>
                        </Button>
                        <Show when={!invite.revoked}>
                          <Button
                            size="icon"
                            variant="_error"
                            use:floating={{
                              tooltip: {
                                placement: "bottom",
                                content: t`Revoke code`,
                              },
                            }}
                            onPress={() => revokeInvite(invite)}
                          >
                            <Symbol>delete</Symbol>
                          </Button>
                        </Show>
                      </DataTable.Cell>
                    </DataTable.Row>
                  )}
                </For>
              </Match>
            </Switch>
          )}
        </DataTable>
      </div>
    </Column>
  );
}

const issueRow = css({
  alignItems: "center",
  flexWrap: "wrap",
});

const usesField = css({
  width: "160px",
});

const codeFieldWrap = css({
  display: "flex",
  alignItems: "center",
  gap: "var(--gap-xs)",
  flex: 1,
  minWidth: 0,

  "& > button": {
    flexShrink: 0,
  },
});

const codeField = css({
  flex: 1,
  minWidth: 0,
});

const tableWrap = css({
  "& td": {
    padding: "6px 8px",
  },

  "& td:last-of-type": {
    whiteSpace: "nowrap",
  },
});

const codeCell = css({
  "& button": {
    display: "inline-block",
    verticalAlign: "middle",
    marginLeft: "var(--gap-sm)",
  },
});

const actionsCell = css({
  whiteSpace: "nowrap",

  "& button": {
    display: "inline-block",
    verticalAlign: "middle",
  },

  "& button + button": {
    marginLeft: "4px",
  },
});

const usageWrap = css({
  lineHeight: 1,

  "& > span": {
    fontSize: "inherit",
  },
});

const revokedRow = css({
  opacity: 0.55,
});

const revokedIcon = css({
  color: "var(--md-sys-color-error)",
});
