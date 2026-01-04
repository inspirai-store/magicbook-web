package checker

import (
	"context"
	"database/sql"
	"fmt"
	"strings"
	"time"

	_ "github.com/go-sql-driver/mysql"
)

// MySQLChecker MySQL 检查器
type MySQLChecker struct {
	dsn string
}

// NewMySQLChecker 创建 MySQL 检查器
func NewMySQLChecker(dsn string) *MySQLChecker {
	return &MySQLChecker{dsn: dsn}
}

// Name 返回检查器名称
func (c *MySQLChecker) Name() string {
	return "MySQL"
}

// Check 执行检查
func (c *MySQLChecker) Check(ctx context.Context) error {
	// 解析 DSN 获取数据库名
	dbName, err := parseDatabaseFromDSN(c.dsn)
	if err != nil {
		return fmt.Errorf("failed to parse DSN: %w", err)
	}

	// 连接到 MySQL
	db, err := sql.Open("mysql", c.dsn)
	if err != nil {
		return fmt.Errorf("failed to open connection: %w", err)
	}
	defer db.Close()

	// 设置连接参数
	db.SetMaxOpenConns(1)
	db.SetMaxIdleConns(1)
	db.SetConnMaxLifetime(10 * time.Second)

	// 带超时的连接测试
	ctx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()

	// 验证连接
	if err := db.PingContext(ctx); err != nil {
		return fmt.Errorf("failed to ping MySQL: %w", err)
	}

	// 验证数据库存在
	var exists bool
	err = db.QueryRowContext(ctx, "SELECT COUNT(*) > 0 FROM information_schema.SCHEMATA WHERE SCHEMA_NAME = ?", dbName).Scan(&exists)
	if err != nil {
		return fmt.Errorf("failed to check database existence: %w", err)
	}
	if !exists {
		return fmt.Errorf("database '%s' does not exist", dbName)
	}

	// 执行测试查询
	var result int
	err = db.QueryRowContext(ctx, "SELECT 1").Scan(&result)
	if err != nil {
		return fmt.Errorf("failed to execute test query: %w", err)
	}
	if result != 1 {
		return fmt.Errorf("unexpected test query result: %d", result)
	}

	return nil
}

// parseDatabaseFromDSN 从 DSN 中解析数据库名
func parseDatabaseFromDSN(dsn string) (string, error) {
	// DSN 格式: user:password@tcp(host:port)/dbname?params
	// 寻找最后一个 )/ 的位置（tcp(host:port) 后面）
	// 使用 LastIndex 因为密码中可能包含 /
	lastSlashIdx := strings.LastIndex(dsn, "/")
	if lastSlashIdx == -1 {
		return "", fmt.Errorf("invalid DSN format: missing '/' separator")
	}

	// 从最后一个 / 之后开始
	dbStartIdx := lastSlashIdx + 1
	if dbStartIdx >= len(dsn) {
		return "", fmt.Errorf("invalid DSN format: no database name after '/'")
	}

	// 获取数据库名部分（去掉查询参数）
	dbPart := dsn[dbStartIdx:]
	if idx := strings.Index(dbPart, "?"); idx != -1 {
		dbPart = dbPart[:idx]
	}

	if dbPart == "" {
		return "", fmt.Errorf("database name not found in DSN")
	}

	return dbPart, nil
}
