package testutil

import (
	"net/http"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/stretchr/testify/assert"
)

func TestSetupTestRouter(t *testing.T) {
	router := SetupTestRouter()
	assert.NotNil(t, router)
}

func TestPerformRequest(t *testing.T) {
	router := SetupTestRouter()
	router.GET("/test", func(c *gin.Context) {
		c.JSON(http.StatusOK, gin.H{"message": "ok"})
	})

	w := PerformRequest(router, "GET", "/test", "")
	assert.Equal(t, http.StatusOK, w.Code)
	assert.Contains(t, w.Body.String(), "ok")
}

func TestPerformAuthRequest(t *testing.T) {
	router := SetupTestRouter()
	router.GET("/auth-test", func(c *gin.Context) {
		token := c.GetHeader("Authorization")
		c.JSON(http.StatusOK, gin.H{"token": token})
	})

	w := PerformAuthRequest(router, "GET", "/auth-test", "", "test-token")
	assert.Equal(t, http.StatusOK, w.Code)
	assert.Contains(t, w.Body.String(), "Bearer test-token")
}

func TestPerformRequestWithHeaders(t *testing.T) {
	router := SetupTestRouter()
	router.GET("/headers-test", func(c *gin.Context) {
		customHeader := c.GetHeader("X-Custom-Header")
		c.JSON(http.StatusOK, gin.H{"custom": customHeader})
	})

	headers := map[string]string{
		"X-Custom-Header": "custom-value",
	}
	w := PerformRequestWithHeaders(router, "GET", "/headers-test", "", headers)
	assert.Equal(t, http.StatusOK, w.Code)
	assert.Contains(t, w.Body.String(), "custom-value")
}
