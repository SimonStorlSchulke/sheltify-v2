package repository

import (
	"fmt"
	"log"
	"os"
	"sheltify-backend/migrations"

	"gorm.io/driver/postgres"
	"gorm.io/gorm"
)

var db *gorm.DB

// ErrNotFound is returned when an entry with the given id does not exist for the tenant.
var ErrNotFound = gorm.ErrRecordNotFound

// Connect opens the database that is configured in the environment and migrates its schema.
func Connect() {
	var dbHost string
	var dbPort string
	var dbName string
	var dbUser string
	var dbPassword string

	if os.Getenv("USE_TEST_DB") == "true" {
		fmt.Println("Using Test-DB")
		dbHost = "localhost"
		dbPort = "5435"
		dbName = "sheltify-test-db"
		dbUser = "postgres"
		dbPassword = "test"
	} else {
		dbHost = os.Getenv("DB_HOST")
		dbPort = os.Getenv("DB_PORT")
		dbName = os.Getenv("DB_NAME")
		dbUser = os.Getenv("DB_USER")
		dbPassword = os.Getenv("DB_PASSWORD")
	}

	dsn := fmt.Sprintf("host=%s user=%s password=%s dbname=%s port=%s sslmode=disable TimeZone=Europe/Berlin", dbHost, dbUser, dbPassword, dbName, dbPort)
	fmt.Printf("Connecting to database %s on %s:%s\n", dbName, dbHost, dbPort)
	if err := Open(dsn); err != nil {
		log.Fatalln("Cannot connect to database:", err)
	}
}

// Open connects to the database of the dsn and migrates its schema.
func Open(dsn string) error {
	connection, err := gorm.Open(postgres.Open(dsn), &gorm.Config{
		PrepareStmt: true,
	})
	if err != nil {
		return err
	}
	db = connection
	migrations.Migrate(db)
	return nil
}
