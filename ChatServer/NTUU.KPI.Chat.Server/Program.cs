using NTUU.KPI.Chat.Server.Application.Extensions;
using NTUU.KPI.Chat.Server.Host.Hubs;
using NTUU.KPI.Chat.Server.Host.Options;
using Orleans.Configuration;
using Orleans.Serialization;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSignalR(options =>
{
    // Allow file uploads up to ~10 MB over the hub (default is 32 KB).
    // Keep this slightly above the client-side MAX_FILE_SIZE (currently 5 MB)
    // to leave headroom for base64 inflation (~4/3) and JSON envelope.
    options.MaximumReceiveMessageSize = 10 * 1024 * 1024;
});

const string DevCorsPolicy = "DevClient";
builder.Services.AddCors(options =>
{
    options.AddPolicy(DevCorsPolicy, policy => policy
        .SetIsOriginAllowed(_ => true) // dev only — any origin
        .AllowAnyHeader()
        .AllowAnyMethod()
        .AllowCredentials());
});

builder.Services.AddApplicationServices();
builder.Services.AddOptionsWithValidateOnStart<ConsulOptions>()
    .BindConfiguration(ConsulOptions.SectionName);

builder.Host.UseOrleans((host, silo) =>
{
    if (builder.Environment.IsDevelopment())
    {
        // Development: localhost clustering + in-memory storage
        silo.UseLocalhostClustering();
        silo.AddMemoryGrainStorage("chatStorage");
    }
    else
    {
        // Production: Consul clustering (AWS) + PostgreSQL storage (RDS)
        silo.UseConsulSiloClustering((options) =>
        {
            var consulOptions = builder.Configuration
                .GetSection(ConsulOptions.SectionName)
                .Get<ConsulOptions>()!;

            options.ConfigureConsulClient(
                new Uri(consulOptions.Address),
                consulOptions.AclToken);
        });

        silo.AddAdoNetGrainStorage("chatStorage", options =>
        {
            options.Invariant = "Npgsql";
            options.ConnectionString = builder.Configuration.GetConnectionString("Database")!;
            options.InitStage = ServiceLifecycleStage.RuntimeInitialize;
        });

        // Allow all types for cross-silo serialization
        silo.Services.AddSerializer(b =>
            b.Configure(opts => opts.AllowAllTypes = true));
    }

    silo.Configure<ClusterOptions>(options =>
    {
        options.ClusterId = builder.Configuration["Orleans:ClusterId"] ?? "chat-cluster";
        options.ServiceId = builder.Configuration["Orleans:ServiceId"] ?? "chat-service";
    });
});

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.UseCors(DevCorsPolicy);
}

app.MapGet("/", () => "NTUU.KPI.Chat Server is running");
app.MapHub<ChatHub>("/chat");

await app.RunAsync();
