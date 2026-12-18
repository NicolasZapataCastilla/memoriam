package version

import (
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestMemoriamBuildDisabledSkipsNetwork(t *testing.T) {
	llamadas := 0
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		llamadas++
		_, _ = w.Write([]byte(`{"tag_name":"v99.0.0"}`))
	}))
	defer srv.Close()

	prevURL, prevDisabled := githubLatestReleaseURL, buildDisabled
	githubLatestReleaseURL, buildDisabled = srv.URL, "1"
	t.Cleanup(func() { githubLatestReleaseURL, buildDisabled = prevURL, prevDisabled })
	t.Setenv(EnvNoUpdateCheck, "")

	got := CheckLatest("3.6.2")
	if got.Status != "" || got.Message != "" {
		t.Fatalf("CheckLatest = %+v, want empty result", got)
	}
	if llamadas != 0 {
		t.Fatalf("server called %d times, want 0", llamadas)
	}
}
