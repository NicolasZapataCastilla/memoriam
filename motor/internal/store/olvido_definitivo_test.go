package store

import (
	"bytes"
	"os"
	"path/filepath"
	"testing"
)

func TestHardDeleteLeavesNoTextOnDisk(t *testing.T) {
	s := newTestStore(t)
	if err := s.CreateSession("s1", "engram", "/tmp/engram"); err != nil {
		t.Fatalf("create session: %v", err)
	}
	var seguro int
	if err := s.db.QueryRow(`SELECT v FROM observations_fts_config WHERE k = 'secure-delete'`).Scan(&seguro); err != nil || seguro != 1 {
		t.Fatalf("el índice de texto no borra en el acto: secure-delete=%d (%v)", seguro, err)
	}
	const marca = "LA-TORTA-LA-TRAE-VENTAS-7f3a9c"
	id, err := s.AddObservation(AddObservationParams{SessionID: "s1", Type: "decision", Title: "Quien trae la torta", Content: marca, Project: "engram", Scope: "project"})
	if err != nil {
		t.Fatalf("add: %v", err)
	}
	if err := s.DeleteObservation(id, true); err != nil {
		t.Fatalf("hard delete: %v", err)
	}
	for _, nombre := range []string{"engram.db", "engram.db-wal"} {
		datos, err := os.ReadFile(filepath.Join(s.DataDir(), nombre))
		if err != nil && !os.IsNotExist(err) {
			t.Fatalf("leer %s: %v", nombre, err)
		}
		if bytes.Contains(datos, []byte(marca)) {
			t.Fatalf("%s todavía tiene el texto olvidado", nombre)
		}
	}
}
