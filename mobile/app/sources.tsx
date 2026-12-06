import { useCallback } from "react";
import { Text, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { SITE_URL } from "@/lib/config";
import { ago, loadSources, sourceState } from "@/lib/sources";
import { b, Chip, Line, Page, useLoad } from "@/business/ui";
import { Button, C, Card, Err, Loading, Muted } from "@/ui";

const DOT = { ok: C.mint, warn: C.magenta, off: C.line };

// /sources: is everything still flowing? Each feed with its last run and
// status, Whoop's connection (connect it on the website), and the last 20 runs.
export default function Sources() {
  const { data, error, refreshing, refresh } = useLoad(useCallback(() => loadSources(), []));

  // Whoop's OAuth runs on the website; afterwards, pull to refresh here.
  const connectWhoop = () =>
    WebBrowser.openBrowserAsync(`${SITE_URL}/life/auth/whoop`, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET, controlsColor: C.blue })
      .then(refresh)
      .catch(() => undefined);

  return (
    <Page title="Sources" sub="Is everything still flowing?" refreshing={refreshing} onRefresh={refresh}>
      {error ? <Err msg={error} /> : null}
      {!data && !error ? <Loading /> : null}
      {data ? (
        <>
          <Card>
            {data.sources.length === 0 ? <Muted>No sources registered.</Muted> : null}
            {data.sources.map((s, i) => {
              const st = sourceState(s, data.now);
              const whoop = s.slug === "whoop";
              return (
                <View key={s.id} style={{ paddingVertical: 10, borderTopWidth: i ? 0.5 : 0, borderTopColor: C.line }}>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: DOT[st], flexShrink: 0 }} accessibilityLabel={st} />
                    <Text style={{ flex: 1, color: C.navy, fontSize: 15, fontWeight: "700" }} numberOfLines={1}>{s.name}</Text>
                    <Text style={b.rowMeta}>{s.enabled ? ago(s.last_run_at, data.now) : "Off"}</Text>
                  </View>
                  <Text style={[b.muted, { fontSize: 12, marginLeft: 17 }]} numberOfLines={1}>{s.method} · {s.cadence}</Text>
                  {whoop ? (
                    <View style={{ marginLeft: 17, marginTop: 4 }}>
                      {data.whoop?.connected ? (
                        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                          <Chip label="Connected" tone="mint" />
                          {s.last_status ? <Text style={[b.muted, { flex: 1 }]} numberOfLines={2}>{s.last_status}</Text> : null}
                        </View>
                      ) : data.whoop ? (
                        <>
                          <View style={{ flexDirection: "row" }}><Chip label="Not connected" tone="magenta" /></View>
                          {data.whoop.configured ? <Button label="Connect Whoop" onPress={connectWhoop} /> : <Text style={[b.muted, { marginTop: 4 }]}>Whoop is not set up on the website yet.</Text>}
                        </>
                      ) : (
                        <Text style={[b.muted, { color: C.magenta }]} numberOfLines={2}>Could not check Whoop: {data.whoopError}</Text>
                      )}
                    </View>
                  ) : s.last_status ? (
                    <Text style={[b.muted, { marginLeft: 17, marginTop: 2 }]} numberOfLines={3}>{s.last_status}</Text>
                  ) : null}
                </View>
              );
            })}
          </Card>

          {data.whoop?.connected && data.whoop.account_email ? <Muted>Whoop is connected as {data.whoop.account_email}.</Muted> : null}

          <Card title="Last 20 runs" style={{ marginTop: 12 }}>
            {data.runs.length === 0 ? <Muted>No workflow runs yet.</Muted> : null}
            {data.runs.map((r) => (
              <View key={r.id} style={{ paddingVertical: 8, borderTopWidth: 0.5, borderTopColor: C.line }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <Chip label={r.status} tone={r.status === "ok" ? "mint" : r.status === "error" ? "magenta" : "gray"} />
                  <Text style={{ flex: 1, color: C.navy, fontWeight: "600", fontSize: 14 }} numberOfLines={1}>{r.workflow}</Text>
                  <Text style={b.rowMeta}>{ago(r.started_at, data.now)}</Text>
                </View>
                <Line k="Items">{`${r.items_in} in · ${r.items_out} out`}</Line>
                {r.error ? <Text style={{ color: C.magenta, fontSize: 13 }} numberOfLines={4}>{r.error}</Text> : null}
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </Page>
  );
}
