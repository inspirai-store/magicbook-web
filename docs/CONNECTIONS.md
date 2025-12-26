# K8s 服务内部连接信息

所有服务已成功部署到 `dev-services` 命名空间。

**🔐 密码信息**: 所有服务使用强随机密码，详细连接信息请查看 `PASSWORDS.md` 文件。

## 部署状态

所有服务运行正常：
- ✅ MySQL 8.0
- ✅ Redis 7
- ✅ MongoDB 7
- ✅ MinIO

## 集群内部访问

### MySQL
**集群内部访问:**
```bash
mysql -h mysql.dev-services.svc.cluster.local -P 3306 -u root -proot123
```

---

### Redis
**集群内部访问:**
```bash
redis-cli -h redis.dev-services.svc.cluster.local -p 6379
```

---

### MongoDB
**集群内部访问:**
```bash
mongosh "mongodb://admin:admin123@mongodb.dev-services.svc.cluster.local:27017"
```

---

### MinIO
**集群内部访问:**
- **API 地址**: http://minio-api.dev-services.svc.cluster.local:9000
- **控制台地址**: http://minio-console.dev-services.svc.cluster.local:9001

---

## 端口总览

| 服务 | 内部端口 | 说明 |
|------|---------|------|
| MySQL | 3306 | 数据库服务 |
| Redis | 6379 | 缓存服务 |
| MongoDB | 27017 | NoSQL 数据库 |
| MinIO API | 9000 | S3 兼容 API |
| MinIO Console | 9001 | Web 管理界面 |

## 常用管理命令

### 查看服务状态
```bash
kubectl get all -n dev-services
```

### 查看日志
```bash
kubectl logs -f deployment/mysql -n dev-services
kubectl logs -f deployment/redis -n dev-services
kubectl logs -f deployment/mongodb -n dev-services
kubectl logs -f deployment/minio -n dev-services
```

### 进入容器
```bash
kubectl exec -it deployment/mysql -n dev-services -- bash
kubectl exec -it deployment/redis -n dev-services -- sh
kubectl exec -it deployment/mongodb -n dev-services -- bash
kubectl exec -it deployment/minio -n dev-services -- sh
```

### 重启服务
```bash
kubectl rollout restart deployment/mysql -n dev-services
kubectl rollout restart deployment/redis -n dev-services
kubectl rollout restart deployment/mongodb -n dev-services
kubectl rollout restart deployment/minio -n dev-services
```

## 注意事项

1. **网络访问**: 所有服务仅支持集群内部访问
2. **数据持久化**: 所有数据存储在 Longhorn 存储中，删除 Pod 不会丢失数据
3. **安全性**: 当前使用的是开发环境密码，生产环境请修改密码
4. **资源监控**: 使用 `kubectl top pods -n dev-services` 查看资源使用情况
