package db

import (
	"context"
	"time"

	"github.com/redis/go-redis/v9"
	"gorm.io/driver/mysql"
	"gorm.io/gorm"
)

var (
	// DB MySQL 数据库连接
	DB *gorm.DB
	// RDB Redis 客户端
	RDB *redis.Client
)

// InitMySQL 初始化 MySQL 连接
func InitMySQL(dsn string) error {
	db, err := gorm.Open(mysql.Open(dsn), &gorm.Config{})
	if err != nil {
		return err
	}
	sqlDB, err := db.DB()
	if err != nil {
		return err
	}
	sqlDB.SetMaxIdleConns(10)
	sqlDB.SetMaxOpenConns(100)
	sqlDB.SetConnMaxLifetime(time.Hour)
	DB = db
	return nil
}

// InitRedis 初始化 Redis 连接
func InitRedis(addr, password string) error {
	rdb := redis.NewClient(&redis.Options{
		Addr:     addr,
		Password: password,
		DB:       0,
	})
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	if err := rdb.Ping(ctx).Err(); err != nil {
		return err
	}
	RDB = rdb
	return nil
}

// AutoMigrate 自动迁移数据库表（仅开发环境）
func AutoMigrate() error {
	return DB.AutoMigrate(
		&User{},
		&CUser{},
		&Book{},
		&BookVersion{},
		&Favorite{},
	)
}

