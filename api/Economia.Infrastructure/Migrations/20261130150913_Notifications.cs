using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace Economia.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class Notifications : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "NotificationSettings",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    Ativo = table.Column<bool>(type: "boolean", nullable: false),
                    Horario = table.Column<string>(type: "text", nullable: false),
                    NtfyAtivo = table.Column<bool>(type: "boolean", nullable: false),
                    NtfyServidor = table.Column<string>(type: "text", nullable: false),
                    NtfyTopico = table.Column<string>(type: "text", nullable: false),
                    WhatsAppAtivo = table.Column<bool>(type: "boolean", nullable: false),
                    WhatsAppTelefone = table.Column<string>(type: "text", nullable: false),
                    WhatsAppChave = table.Column<string>(type: "text", nullable: false),
                    IncluirPendentes = table.Column<bool>(type: "boolean", nullable: false),
                    IncluirDizimo = table.Column<bool>(type: "boolean", nullable: false),
                    IncluirLimites = table.Column<bool>(type: "boolean", nullable: false),
                    IncluirParcelas = table.Column<bool>(type: "boolean", nullable: false),
                    IncluirAReceber = table.Column<bool>(type: "boolean", nullable: false),
                    EnviarSemNovidades = table.Column<bool>(type: "boolean", nullable: false),
                    UltimoEnvio = table.Column<DateOnly>(type: "date", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_NotificationSettings", x => x.Id);
                });

            migrationBuilder.InsertData(
                table: "NotificationSettings",
                columns: new[] { "Id", "Ativo", "EnviarSemNovidades", "Horario", "IncluirAReceber", "IncluirDizimo", "IncluirLimites", "IncluirParcelas", "IncluirPendentes", "NtfyAtivo", "NtfyServidor", "NtfyTopico", "UltimoEnvio", "WhatsAppAtivo", "WhatsAppChave", "WhatsAppTelefone" },
                values: new object[] { 1, false, false, "20:00", true, true, true, true, true, false, "https://ntfy.sh", "", null, false, "", "" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "NotificationSettings");
        }
    }
}
