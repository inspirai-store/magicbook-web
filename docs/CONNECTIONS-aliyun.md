# K8s 服务内部连接信息

所有服务已成功部署到 `dev-services` 命名空间。

## 集群内部访问

### MySQL
**集群内部访问:**
```bash
mysql.dev-services.svc.cluster.local:3306
```

**Root 用户:**
- 用户名: `root`
- 密码: `DAZezFX6kw3VWaCCR0kvR03fuBTV/wGj`

**普通用户:**
- 用户名: `devuser`
- 密码: `kyeO0JYhhO3R4XLeQg6APRgXTi/XAimp`
- 数据库: `devdb`

---

### Redis
**集群内部访问:**
```bash
redis.dev-services.svc.cluster.local:6379
```

## Redis

- 密码: `HL+4E5JXv2zGQ1TivobhKcNvXtdSB189`

---

### MongoDB
**集群内部访问:**
```bash
mongodb.dev-services.svc.cluster.local:27017
```

## MongoDB

- 用户名: `admin`
- 密码: `J63ST9rbn5mDVPEjR4mmaRhfJHkeZhfC`

---

### MinIO
**集群内部访问:**
- **API 地址**: http://minio-api.dev-services.svc.cluster.local:9000
- **公开读地址**: http://minio.inner.inspirai.store
- **控制台地址**: http://minio-console.dev-services.svc.cluster.local:9001

## MinIO

- 用户名: `minioadmin`
- 密码: `c4vap2id5+D3iacpxXa5/2nBDK9rmVC6`
---

## 端口总览

| 服务 | 内部端口 | 说明 |
|------|---------|------|
| MySQL | 3306 | 数据库服务 |
| Redis | 6379 | 缓存服务 |
| MongoDB | 27017 | NoSQL 数据库 |
| MinIO API | 9000 | S3 兼容 API |
| MinIO Console | 9001 | Web 管理界面 |
